#ifdef SFBUS_BOOT
#include <Arduino.h>
#include "boot_stm32_layout.h"
#include "module_update_dispatch.h"
#include "usart.h"

using namespace sfbus;
using namespace sfbus::update;
using namespace moduleBoot;

static uint8_t address;
static Parser parser;
static Receiver<CAPACITY / CHUNK_BYTES> receiver;
static uint32_t uid[3];

static bool erase(uint32_t first, uint32_t count) {
  FLASH_EraseInitTypeDef operation{};
  operation.TypeErase = FLASH_TYPEERASE_PAGES;
  operation.Banks = FLASH_BANK_1;
  operation.Page = (first - FLASH_ADDRESS) / FLASH_PAGE_SIZE;
  operation.NbPages = count;
  uint32_t failedPage;
  if (HAL_FLASH_Unlock() != HAL_OK) return false;
  const bool ok = HAL_FLASHEx_Erase(&operation, &failedPage) == HAL_OK;
  HAL_FLASH_Lock();
  return ok;
}

static bool program(uint32_t address, const uint8_t *bytes, size_t size) {
  if (HAL_FLASH_Unlock() != HAL_OK) return false;
  bool ok = true;
  for (size_t i = 0; i < size && ok; i += sizeof(uint64_t)) {
    uint64_t word = UINT64_MAX;
    const size_t remaining = size - i;
    memcpy(&word, bytes + i, remaining < sizeof word ? remaining : sizeof word);
    const auto current = *reinterpret_cast<const volatile uint64_t *>(address + i);
    if (current == word) continue;
    ok = HAL_FLASH_Program(FLASH_TYPEPROGRAM_DOUBLEWORD, address + i, word) == HAL_OK;
  }
  HAL_FLASH_Lock();
  return ok;
}

struct FlashPort {
  SlotVersions versions;
  bool reset = false;
  uint32_t capacity() const { return CAPACITY; }
  uint16_t chip() const { return uint16_t(HAL_GetDEVID()); }
  uint16_t revision() const { return REVISION; }
  uint32_t installedVersion() const { return versions.floor; }
  bool clear() {
    if (!erase(METADATA, 1)) return false;
    versions.erased();
    return erase(APPLICATION, CAPACITY / FLASH_PAGE_SIZE);
  }
  bool prepare(const Image &) {
    // The last installed version stays as the downgrade floor while the slot is replaced; Ping reports none.
    if (!erase(METADATA, 1)) return false;
    versions.replacing();
    return erase(APPLICATION, CAPACITY / FLASH_PAGE_SIZE);
  }
  bool store(uint32_t offset, const uint8_t *bytes, size_t length) {
    return program(APPLICATION + offset, bytes, length);
  }
  bool read(uint32_t offset, uint8_t *bytes, size_t length) {
    memcpy(bytes, reinterpret_cast<const void *>(APPLICATION + offset), length);
    return true;
  }
  bool publish(const Image &image) {
    // Program the magic doubleword last. An interrupted write leaves the header invalid.
    const uint32_t header[] = {0x31504653u, image.size, image.crc, image.version,
                               uint32_t(image.chip) | (uint32_t(image.revision) << 16)};
    const auto *bytes = reinterpret_cast<const uint8_t *>(header);
    Image checked{};
    if (!bootable(bytes, reinterpret_cast<const uint8_t *>(APPLICATION), CAPACITY,
                  {APPLICATION, RAM_BASE, RAM_SIZE, chip(), REVISION}, checked)) return false;
    if (!program(METADATA + 8, bytes + 8, HEADER_BYTES - 8) ||
        !program(METADATA, bytes, 8)) return false;
    reset = memcmp(reinterpret_cast<const void *>(METADATA), header, HEADER_BYTES) == 0;
    return reset;
  }
};

static FlashPort flash;

static void reply(uint8_t command, const void *payload, uint8_t length) {
  uint8_t wire[MAX_FRAME];
  const size_t count = encode(wire, address, command | REPLY, payload, length);
  delayMicroseconds(500);
  bus_write(wire, count);
}

static void setEnum(bool high) { GPIOB->BSRR = high ? (1u << 9) : (1u << 25); }

static void handle(const Frame &request) {
  if (request.cmd & REPLY) return;             // another module's reply, as the application ignores them
  if (request.cmd == C_UNASSIGN && request.addr == ADDR_BCAST) {
    address = ADDR_NEW;
    setEnum(false);
  } else if (request.cmd == C_ADVANCE && request.addr == ADDR_BCAST && address) {
    setEnum(true);
  } else if (request.addr == ADDR_NEW && !address && (GPIOB->IDR & (1u << 7))) {
    const Ping ping{FW_VERSION, {uid[0], uid[1], uid[2]}, flash.versions.shown, VERSION,
                    flash.chip(), REVISION};
    if (request.cmd == C_DISCOVER && request.len == 1) {
      delayMicroseconds(discoverSlot(uid, request.data[0]) * SLOT_US);
      reply(request.cmd, &ping, sizeof ping);
    } else if (request.cmd == C_ASSIGN && request.len == sizeof(AssignMsg)) {
      AssignMsg assign{};
      memcpy(&assign, request.data, sizeof assign);
      if (assign.addr && assign.addr <= ADDR_MAX && memcmp(uid, assign.uid, sizeof uid) == 0) {
        address = assign.addr;
        reply(request.cmd, &ping, sizeof ping);
      }
    }
  } else if (address && request.addr == address && request.cmd == C_PING && !request.len) {
    const Ping ping{FW_VERSION, {uid[0], uid[1], uid[2]}, flash.versions.shown, VERSION,
                    flash.chip(), REVISION};
    reply(request.cmd, &ping, sizeof ping);
  } else if (address && request.addr == address && request.cmd == C_UPDATE_ENTER) {
    const ReplyMsg outcome{0, request.len ? Result::invalid : Result::ok};
    reply(request.cmd, &outcome, sizeof outcome);
  } else if (address && request.addr == address && request.cmd == C_UPDATE_EXIT) {
    // Back to the application the slot still holds (a refused update, a lost reply). With none, stay.
    const bool leave = !request.len && flash.versions.shown;
    const ReplyMsg outcome{0, leave ? Result::ok : Result::invalid};
    reply(request.cmd, &outcome, sizeof outcome);
    if (leave) NVIC_SystemReset();
  } else if (address && request.addr == address && request.cmd == C_UPDATE_ERASE) {
    Result result = Result::invalid;
    if (!request.len) {
      receiver = {};
      result = flash.clear() ? Result::ok : Result::flashError;
    }
    const ReplyMsg outcome{0, result};
    reply(request.cmd, &outcome, sizeof outcome);
  } else {
    Frame response{};
    if (dispatch(request, address, receiver, flash, response))
      reply(request.cmd, response.data, response.len);
    if (flash.reset) NVIC_SystemReset();
  }
}

// Change stack pointers and branch without a compiler-generated stack access.
__attribute__((naked, noreturn)) static void jump(uint32_t, uint32_t) {
  __asm volatile("msr msp, r0\n cpsie i\n bx r1");
}

void setup() {
  const bool requested = mailbox()[0] == REQUEST;
  const uint32_t placement = mailbox()[1];
  mailbox()[0] = 0;
  bus_init(BAUD);
  // The reset window (module_update_dispatch.h): the way back in when the application can't be asked.
  const bool held = !requested && heldAtReset(parser, bus_read, millis);
  Image image{};
  if (applicationImage(flash.chip(), image)) {
    flash.versions.booted(image.version);
    if (!requested && !held) {
      __HAL_RCC_USART1_FORCE_RESET();          // the application sets the bus UART up from reset values
      __HAL_RCC_USART1_RELEASE_RESET();
      HAL_RCC_DeInit();
      __disable_irq();
      SysTick->CTRL = 0;
      SCB->ICSR = SCB_ICSR_PENDSTCLR_Msk | SCB_ICSR_PENDSVCLR_Msk;
      NVIC->ICER[0] = UINT32_MAX;
      NVIC->ICPR[0] = UINT32_MAX;
      SCB->VTOR = APPLICATION;
      __DSB();
      __ISB();
      mailbox()[0] = handoverWord(VERSION);    // the application reports which bootloader it runs behind
      const auto *vectors = reinterpret_cast<const uint32_t *>(APPLICATION);
      jump(vectors[0], vectors[1]);
    }
  }
  if (requested && (placement & 0xff) <= ADDR_MAX) address = uint8_t(placement);
  __HAL_RCC_GPIOB_CLK_ENABLE();
  setEnum(requested && address && (placement & 0x100));
  GPIO_InitTypeDef pins{};
  pins.Pin = GPIO_PIN_9;
  pins.Mode = GPIO_MODE_OUTPUT_PP;
  HAL_GPIO_Init(GPIOB, &pins);
  pins.Pin = GPIO_PIN_7;                       // ENUM_IN: input with pull-down, as in the application
  pins.Mode = GPIO_MODE_INPUT;
  pins.Pull = GPIO_PULLDOWN;
  HAL_GPIO_Init(GPIOB, &pins);
  uid[0] = HAL_GetUIDw0();
  uid[1] = HAL_GetUIDw1();
  uid[2] = HAL_GetUIDw2();
}

void loop() {
  const int byte = bus_read();
  if (byte >= 0 && parser.feed(byte, millis())) handle(parser.frame());
}
#endif
