// PY32F003 startup: vector table and reset handler (GCC). Vector order from the device's interrupt list
// (py32f003x8.h IRQn_Type). Unused interrupts land in Default_Handler, which hangs; the watchdog then resets.
#ifdef SFBUS_PY32
#include <stdint.h>

extern uint32_t _estack, _sidata, _sdata, _edata, _sbss, _ebss;
extern void SystemInit(void);
extern void __libc_init_array(void);
extern int main(void);

void Reset_Handler(void);
void Default_Handler(void) { for (;;) {} }

#define WEAK __attribute__((weak, alias("Default_Handler")))
void NMI_Handler(void) WEAK;
void HardFault_Handler(void) WEAK;
void SVC_Handler(void) WEAK;
void PendSV_Handler(void) WEAK;
void SysTick_Handler(void) WEAK;
void WWDG_IRQHandler(void) WEAK;
void PVD_IRQHandler(void) WEAK;
void RTC_IRQHandler(void) WEAK;
void FLASH_IRQHandler(void) WEAK;
void RCC_IRQHandler(void) WEAK;
void EXTI0_1_IRQHandler(void) WEAK;
void EXTI2_3_IRQHandler(void) WEAK;
void EXTI4_15_IRQHandler(void) WEAK;
void DMA1_Channel1_IRQHandler(void) WEAK;
void DMA1_Channel2_3_IRQHandler(void) WEAK;
void ADC_COMP_IRQHandler(void) WEAK;
void TIM1_BRK_UP_TRG_COM_IRQHandler(void) WEAK;
void TIM1_CC_IRQHandler(void) WEAK;
void TIM3_IRQHandler(void) WEAK;
void LPTIM1_IRQHandler(void) WEAK;
void TIM14_IRQHandler(void) WEAK;
void TIM16_IRQHandler(void) WEAK;
void TIM17_IRQHandler(void) WEAK;
void I2C1_IRQHandler(void) WEAK;
void SPI1_IRQHandler(void) WEAK;
void USART1_IRQHandler(void) WEAK;
void USART2_IRQHandler(void) WEAK;

__attribute__((section(".isr_vector"), used))
void (*const vectors[16 + 32])(void) = {
  (void (*)(void))&_estack, Reset_Handler, NMI_Handler, HardFault_Handler,
  0, 0, 0, 0, 0, 0, 0, SVC_Handler, 0, 0, PendSV_Handler, SysTick_Handler,
  WWDG_IRQHandler,                  // 0
  PVD_IRQHandler,                   // 1
  RTC_IRQHandler,                   // 2
  FLASH_IRQHandler,                 // 3
  RCC_IRQHandler,                   // 4
  EXTI0_1_IRQHandler,               // 5
  EXTI2_3_IRQHandler,               // 6
  EXTI4_15_IRQHandler,              // 7
  0,                                // 8
  DMA1_Channel1_IRQHandler,         // 9
  DMA1_Channel2_3_IRQHandler,       // 10
  0,                                // 11
  ADC_COMP_IRQHandler,              // 12
  TIM1_BRK_UP_TRG_COM_IRQHandler,   // 13
  TIM1_CC_IRQHandler,               // 14
  0,                                // 15
  TIM3_IRQHandler,                  // 16
  LPTIM1_IRQHandler,                // 17
  0,                                // 18
  TIM14_IRQHandler,                 // 19
  0,                                // 20
  TIM16_IRQHandler,                 // 21
  TIM17_IRQHandler,                 // 22
  I2C1_IRQHandler,                  // 23
  0,                                // 24
  SPI1_IRQHandler,                  // 25
  0,                                // 26
  USART1_IRQHandler,                // 27
  USART2_IRQHandler,                // 28
  0, 0, 0,                          // 29-31
};

void Reset_Handler(void) {
  uint32_t *src = &_sidata, *dst = &_sdata;
  while (dst < &_edata) *dst++ = *src++;
  for (dst = &_sbss; dst < &_ebss;) *dst++ = 0;
  SystemInit();
  __libc_init_array();
  main();
  for (;;) {}
}
#endif
