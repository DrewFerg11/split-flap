// PY32F003 system: 24 MHz HSI clock, 1 ms SysTick, the independent watchdog, and main() calling node.cpp's
// setup() / loop().
//
// Clock: HSI set to 24 MHz with the factory trim for that frequency (stored at 0x1FFF0F10), AHB and APB
// undivided, no flash wait state (0 WS covers up to 24 MHz).
// Watchdog: about 0.5 s (LSI 32.768 kHz / 32, reload 500), fed after every loop(). The longest wait inside
// loop() is an enumeration reply slot (up to 14 ms). A watchdog reset puts every pin back to its reset state,
// which leaves the motor driver's inputs undriven (DRV8870 inputs pulled low = coast). Frozen while a debugger
// halts the core.
#ifdef SFBUS_PY32
#include "py32f003x8.h"
#include "usart.h"
#ifdef SFBUS_RELOCATED
#include "boot_py32_layout.h"
#endif

extern "C" void setup();
extern "C" void loop();

extern "C" {
uint32_t SystemCoreClock = 24000000;

void SystemInit(void) {
  const uint32_t trim24 = *(const volatile uint32_t *)0x1FFF0F10 & 0x1FFF;
  RCC->ICSCR = (RCC->ICSCR & 0xFFFF0000u) | (4u << RCC_ICSCR_HSI_FS_Pos) | trim24;   // HSI_FS 4 = 24 MHz
  while (!(RCC->CR & RCC_CR_HSIRDY)) {}
#ifdef SFBUS_RELOCATED
  SCB->VTOR = moduleBoot::APPLICATION;      // behind the bus bootloader (node-v03)
#else
  SCB->VTOR = FLASH_BASE;
#endif
}
}

namespace sys {
volatile uint32_t ms = 0;
}

extern "C" void SysTick_Handler(void) { sys::ms++; }

// The PY32 doesn't start the LSI for the watchdog by itself: without it the IWDG's PR/RLR updates never complete
// (SR stays 3). Both waits are bounded so a clock fault can't hang start-up.
static void watchdogStart() {
  RCC->APBENR1 |= RCC_APBENR1_DBGEN;
  DBGMCU->APBFZ1 |= DBGMCU_APB_FZ1_DBG_IWDG_STOP;
  RCC->CSR |= RCC_CSR_LSION;
  uint32_t t0 = sys::ms;
  while (!(RCC->CSR & RCC_CSR_LSIRDY) && sys::ms - t0 < 10) {}
  IWDG->KR = 0xCCCC;                           // start
  IWDG->KR = 0x5555;                           // unlock PR / RLR
  IWDG->PR = 3;                                // /32: 1.024 kHz
  IWDG->RLR = 500;                             // ~0.5 s
  t0 = sys::ms;
  while (IWDG->SR && sys::ms - t0 < 50) {}
  IWDG->KR = 0xAAAA;
}

#ifndef SFBUS_BOOT
static void printHex(uint32_t v) {
  uint8_t s[8];
  for (int i = 0; i < 8; i++) s[i] = "0123456789ABCDEF"[(v >> (28 - 4 * i)) & 0xF];
  dbg_write(s, 8);
}

static void print(const char *s) {
  uint16_t n = 0;
  while (s[n]) n++;
  dbg_write((const uint8_t *)s, n);
}
#endif

int main() {
  SysTick_Config(SystemCoreClock / 1000);
  NVIC_SetPriority(SysTick_IRQn, 0);

#ifndef SFBUS_BOOT
  // Boot banner on the debug UART (J6 pads 6/7, 115200 8N1): chip UID and why it reset.
  const uint32_t csr = RCC->CSR;
  RCC->CSR |= RCC_CSR_RMVF;
  dbg_init(115200);
  print("\r\nsplit-flap module (PY32F003) uid ");
  for (int i = 0; i < 3; i++) { printHex(((const volatile uint32_t *)UID_BASE)[i]); print(i < 2 ? "-" : ""); }
  print(" reset ");
  printHex(csr);
  print("\r\n");
#endif

  setup();
  watchdogStart();
  for (;;) {
    loop();
    IWDG->KR = 0xAAAA;
  }
}
#endif
