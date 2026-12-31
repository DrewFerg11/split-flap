// Bus bootloader for the PY32F003 module board (v0.3): the boot-py32 build. The same behaviour as the STM32
// bootloader (boot_stm32.cpp): on reset it starts a valid application unless the application asked for the
// bootloader, otherwise it answers on the bus (discovery, ping, update, erase). Chip access goes through the
// hw.h seam and the PY32 USART code; only the flash port below is specific to this chip.
//
// PY32 flash: 128-byte pages, 4 KB sectors, and a page can only be programmed whole. The erase and program
// timings for the clock in use are loaded from the factory table before every operation (reference manual
// §4.8, as Puya's HAL does). Each 64-byte bus chunk is merged into a copy of its page and the page rewritten
// (include/flash_page.h), so chunks may arrive in any order or twice. The controller leaves the bus quiet for
// 50 ms after each DATA frame, which covers the page erase and program.
#if defined(SFBUS_BOOT) && defined(SFBUS_PY32)
#include <string.h>
#include "py32f003x8.h"
#include "boot_py32_layout.h"
#include "flash_page.h"
#include "hw.h"
#include "module_update_dispatch.h"
#include "usart.h"

extern "C" void setup();
extern "C" void loop();

using namespace sfbus;
using namespace sfbus::update;
using namespace moduleBoot;

namespace {

uint8_t address;
Parser parser;
Receiver<CAPACITY / CHUNK_BYTES> receiver;
uint32_t uid[3];

// ---- flash ---------------------------------------------------------------------------------------------

constexpr uint32_t FLASH_TIMEOUT_MS = 100;

void feedWatchdog() { IWDG->KR = 0xAAAA; }

// Factory erase/program timings, one 20-byte record per HSI frequency (HSI_FS 0..4; this firmware runs at
// 24 MHz, HSI_FS 4). The register split is the one Puya's HAL uses.
void loadTimings() {
  static const uint32_t TABLE[5] = {0x1FFF0F1C, 0x1FFF0F30, 0x1FFF0F44, 0x1FFF0F58, 0x1FFF0F6C};
  uint32_t fs = (RCC->ICSCR & RCC_ICSCR_HSI_FS) >> RCC_ICSCR_HSI_FS_Pos;
  if (fs > 4) fs = 0;
  const volatile uint32_t *t = reinterpret_cast<const volatile uint32_t *>(TABLE[fs]);
  FLASH->TS0 = t[0] & 0xFF;
  FLASH->TS1 = (t[0] >> 16) & 0x1FF;
  FLASH->TS3 = (t[0] >> 8) & 0xFF;
  FLASH->TS2P = t[1] & 0xFF;
  FLASH->TPS3 = (t[1] >> 16) & 0x7FF;
  FLASH->PERTPE = t[2] & 0x1FFFF;
  FLASH->SMERTPE = t[3] & 0x1FFFF;
  FLASH->PRGTPE = t[4] & 0xFFFF;
  FLASH->PRETPE = (t[4] >> 16) & 0x3FFF;
}

bool waitIdle() {
  const uint32_t t0 = hw::millis();
  while (FLASH->SR & FLASH_SR_BSY) {
    if (hw::millis() - t0 > FLASH_TIMEOUT_MS) return false;
  }
  const bool ok = !(FLASH->SR & FLASH_SR_WRPERR);
  FLASH->SR = FLASH_SR_EOP | FLASH_SR_WRPERR | FLASH_SR_OPTVERR;   // write 1 to clear
  return ok;
}

bool unlock() {
  if (FLASH->CR & FLASH_CR_LOCK) {
    FLASH->KEYR = FLASH_KEY1;
    FLASH->KEYR = FLASH_KEY2;
  }
  if (FLASH->CR & FLASH_CR_LOCK) return false;
  loadTimings();
  return waitIdle();
}

void lock() { FLASH->CR |= FLASH_CR_LOCK; }

// Erases the page (or 4 KB sector) holding address: set PER (or SER), write any word in it.
bool eraseAt(uint32_t at, bool sector) {
  feedWatchdog();
  if (!unlock()) return false;
  const uint32_t mode = sector ? FLASH_CR_SER : FLASH_CR_PER;
  FLASH->CR |= mode;
  *reinterpret_cast<volatile uint32_t *>(at) = 0xFF;
  const bool ok = waitIdle();
  FLASH->CR &= ~mode;
  lock();
  return ok;
}

// The page buffer is filled from RAM: the last word starts the write, after PGSTRT is set. Puya's HAL runs
// this sequence from RAM with interrupts off; so does this.
__attribute__((section(".data.ramfunc"), noinline)) void fillPage(volatile uint32_t *dest, const uint32_t *src) {
  for (unsigned i = 0; i < 31; ++i) dest[i] = src[i];
  FLASH->CR |= FLASH_CR_PGSTRT;
  dest[31] = src[31];
}

bool programPage(uint32_t at, const uint32_t *words) {
  feedWatchdog();
  if (!unlock()) return false;
  FLASH->CR |= FLASH_CR_PG;
  const uint32_t primask = __get_PRIMASK();
  __disable_irq();
  void (*volatile fill)(volatile uint32_t *, const uint32_t *) = fillPage;   // a long call into RAM
  fill(reinterpret_cast<volatile uint32_t *>(at), words);
  __set_PRIMASK(primask);
  const bool ok = waitIdle();
  FLASH->CR &= ~FLASH_CR_PG;
  lock();
  return ok && memcmp(reinterpret_cast<const void *>(at), words, PAGE_BYTES) == 0;
}

// Writes length bytes at an address inside one page, merging them into the page's current contents.
bool writeInPage(uint32_t at, const uint8_t *bytes, size_t length) {
  const uint32_t page = at & ~(PAGE_BYTES - 1);
  uint32_t merged[PAGE_BYTES / 4];
  const auto action = flashPage::merge(reinterpret_cast<const uint8_t *>(page), PAGE_BYTES, at - page, bytes,
                                       length, reinterpret_cast<uint8_t *>(merged));
  if (action == flashPage::Action::none) return true;
  if (action == flashPage::Action::eraseAndProgram && !eraseAt(page, false)) return false;
  return programPage(page, merged);
}

bool eraseRange(uint32_t start, uint32_t end) {
  return flashPage::eraseRange(start, end, PAGE_BYTES, SECTOR_BYTES,
                               [](uint32_t at, bool sector) { return eraseAt(at, sector); });
}

struct FlashPort {
  SlotVersions versions;
  bool reset = false;
  uint32_t capacity() const { return CAPACITY; }
  uint16_t chip() const { return hw::deviceId(); }
  uint16_t revision() const { return REVISION; }
  uint32_t installedVersion() const { return versions.floor; }
  bool clear() {
    if (!eraseAt(METADATA, false)) return false;
    versions.erased();
    return eraseRange(APPLICATION, METADATA);
  }
  bool prepare(const Image &) {
    // Invalidate the slot only: every chunk erases and rewrites its own page, so the old application's pages
    // need no erase here, and bytes past the new image's size are outside its CRC. Keeps BEGIN quick.
    // The last installed version stays as the downgrade floor; Ping reports none from here on.
    if (!eraseAt(METADATA, false)) return false;
    versions.replacing();
    return true;
  }
  bool store(uint32_t offset, const uint8_t *bytes, size_t length) {
    // Chunks are 64-byte aligned, so a chunk never crosses a 128-byte page.
    return writeInPage(APPLICATION + offset, bytes, length);
  }
  bool read(uint32_t offset, uint8_t *bytes, size_t length) {
    memcpy(bytes, reinterpret_cast<const void *>(APPLICATION + offset), length);
    return true;
  }
  bool publish(const Image &image) {
    // The page write puts all 20 header bytes down at once; a torn write fails the magic or the CRC check.
    const uint32_t header[] = {0x31504653u, image.size, image.crc, image.version,
                               uint32_t(image.chip) | (uint32_t(image.revision) << 16)};
    const auto *bytes = reinterpret_cast<const uint8_t *>(header);
    Image checked{};
    if (!bootable(bytes, reinterpret_cast<const uint8_t *>(APPLICATION), CAPACITY,
                  {APPLICATION, RAM_BASE, RAM_SIZE, chip(), REVISION}, checked)) return false;
    if (!writeInPage(METADATA, bytes, HEADER_BYTES)) return false;
    reset = memcmp(reinterpret_cast<const void *>(METADATA), header, HEADER_BYTES) == 0;
    return reset;
  }
};

FlashPort flash;

// ---- bus -----------------------------------------------------------------------------------------------

void reply(uint8_t command, const void *payload, uint8_t length) {
  uint8_t wire[MAX_FRAME];
  const size_t count = encode(wire, address, command | REPLY, payload, length);
  hw::delayMicroseconds(500);
  bus_write(wire, count);
}

Ping identity() {
  return {FW_VERSION, {uid[0], uid[1], uid[2]}, flash.versions.shown, VERSION, flash.chip(), REVISION};
}

void handle(const Frame &request) {
  if (request.cmd & REPLY) return;             // another module's reply, as the application ignores them
  if (request.cmd == C_UNASSIGN && request.addr == ADDR_BCAST) {
    address = ADDR_NEW;
    hw::enumOut(false);
  } else if (request.cmd == C_ADVANCE && request.addr == ADDR_BCAST && address) {
    hw::enumOut(true);
  } else if (request.addr == ADDR_NEW && !address && hw::enumIn()) {
    const Ping ping = identity();
    if (request.cmd == C_DISCOVER && request.len == 1) {
      hw::delayMicroseconds(discoverSlot(uid, request.data[0]) * SLOT_US);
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
    const Ping ping = identity();
    reply(request.cmd, &ping, sizeof ping);
  } else if (address && request.addr == address && request.cmd == C_UPDATE_ENTER) {
    const ReplyMsg outcome{0, request.len ? Result::invalid : Result::ok};
    reply(request.cmd, &outcome, sizeof outcome);
  } else if (address && request.addr == address && request.cmd == C_UPDATE_EXIT) {
    // Back to the application the slot still holds (a refused update, a lost reply). With none, stay.
    const bool leave = !request.len && flash.versions.shown;
    const ReplyMsg outcome{0, leave ? Result::ok : Result::invalid};
    reply(request.cmd, &outcome, sizeof outcome);
    if (leave) hw::systemReset();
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
    if (flash.reset) hw::systemReset();
  }
}

// Change stack pointers and branch without a compiler-generated stack access.
__attribute__((naked, noreturn)) void jump(uint32_t, uint32_t) {
  __asm volatile("msr msp, r0\n cpsie i\n bx r1");
}

}  // namespace

void setup() {
  const bool requested = mailbox()[0] == REQUEST;
  const uint32_t placement = mailbox()[1];
  mailbox()[0] = 0;
  bus_init(BAUD);
  // The reset window (module_update_dispatch.h): the way back in when the application can't be asked.
  const bool held = !requested && heldAtReset(parser, bus_read, hw::millis);
  Image image{};
  if (applicationImage(flash.chip(), image)) {
    flash.versions.booted(image.version);
    if (!requested && !held) {
      RCC->APBRSTR1 |= RCC_APBRSTR1_USART2RST;    // the application sets the bus UART up from reset values
      RCC->APBRSTR1 &= ~RCC_APBRSTR1_USART2RST;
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
  hw::enumInit();                              // ENUM_IN input with pull-down, ENUM_OUT low
  hw::enumOut(requested && address && (placement & 0x100));
  hw::uid(uid);
}

void loop() {
  const int byte = bus_read();
  if (byte >= 0 && parser.feed(byte, hw::millis())) handle(parser.frame());
}
#endif
