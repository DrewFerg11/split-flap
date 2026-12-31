// STM32G031 implementation of the module hardware seam (include/hw.h). The register sequences are the ones
// node.cpp used before the seam existed, moved here unchanged.
//
//   PC15 LED                    PA0/PA1 ENC_A/B  TIM2 encoder mode (AF2)
//   PA6/PA7 MOT_IN1/IN2 TIM3    PA4 ISEN_ADC     PA5 HALL (low = magnet, EXTI)
//   PB7 ENUM_IN                 PB9 ENUM_OUT
#ifndef SFBUS_BRIDGE
#include <Arduino.h>
#include "hw.h"

namespace {

const uint32_t PWM_HZ = 20000;

uint32_t D_HALL, D_ISEN;
uint32_t pwmTop;  // ARR + 1

}  // namespace

namespace hw {

// ---- time ------------------------------------------------------------------------------------------------

uint32_t millis() { return ::millis(); }
uint32_t micros() { return ::micros(); }
void delayMicroseconds(uint32_t us) { ::delayMicroseconds(us); }

// ---- LED -------------------------------------------------------------------------------------------------

void ledInit() { __HAL_RCC_GPIOC_CLK_ENABLE(); GPIOC->MODER = (GPIOC->MODER & ~(3u << 30)) | (1u << 30); }
void ledSet(bool on) { GPIOC->BSRR = on ? (1u << 15) : (1u << 31); }

// ---- ENUM ------------------------------------------------------------------------------------------------

bool enumIn() { return GPIOB->IDR & (1u << 7); }
void enumOut(bool on) { GPIOB->BSRR = on ? (1u << 9) : (1u << 25); }
bool enumOutHigh() { return GPIOB->ODR & (1u << 9); }

void enumInit() {
  __HAL_RCC_GPIOB_CLK_ENABLE();                // PB7 ENUM_IN: input with pull-down
  GPIOB->MODER &= ~(3u << 14);
  GPIOB->PUPDR = (GPIOB->PUPDR & ~(3u << 14)) | (2u << 14);
  enumOut(false);                              // PB9 ENUM_OUT: output, low until this module is placed
  GPIOB->MODER = (GPIOB->MODER & ~(3u << 18)) | (1u << 18);
  // Co-bonded pins (PB8, PC14, PA8, PB0-2, PA11/12, PA15, PB4-6) stay analog: design §7.1.
}

// ---- encoder ---------------------------------------------------------------------------------------------

void encInit() {
  __HAL_RCC_TIM2_CLK_ENABLE();
  __HAL_RCC_GPIOA_CLK_ENABLE();
  GPIO_InitTypeDef g = {};
  g.Pin = GPIO_PIN_0 | GPIO_PIN_1;
  g.Mode = GPIO_MODE_AF_PP;
  g.Pull = GPIO_NOPULL;                        // 10 k pull-ups on the board
  g.Speed = GPIO_SPEED_FREQ_LOW;
  g.Alternate = GPIO_AF2_TIM2;
  HAL_GPIO_Init(GPIOA, &g);
  TIM2->CR1 = 0;
  TIM2->PSC = 0;
  TIM2->ARR = 0xFFFFFFFF;
  TIM2->CCMR1 = (1 << 0) | (1 << 8) | (0x3 << 4) | (0x3 << 12);  // TI1/TI2, filter 8 samples
  TIM2->CCER = 0;
  TIM2->SMCR = 3;                              // encoder mode 3: both edges of both inputs
  TIM2->CNT = 0;
  TIM2->CR1 = TIM_CR1_CEN;
}

int32_t encRaw() { return (int32_t)TIM2->CNT; }
void encZero() { TIM2->CNT = 0; }

// ---- hall ------------------------------------------------------------------------------------------------

void hallInit(void (*onFalling)()) {
  D_HALL = pinNametoDigitalPin(PA_5);
  pinMode(D_HALL, INPUT);                      // 10 k pull-up on the board
  attachInterrupt(D_HALL, onFalling, FALLING);
}

bool hallActive() { return digitalRead(D_HALL) == LOW; }

// ---- motor PWM -------------------------------------------------------------------------------------------

uint32_t pwmInit() {
  __HAL_RCC_GPIOA_CLK_ENABLE();
  __HAL_RCC_TIM3_CLK_ENABLE();
  GPIO_InitTypeDef g = {};
  g.Pin = GPIO_PIN_6 | GPIO_PIN_7;
  g.Mode = GPIO_MODE_AF_PP;
  g.Pull = GPIO_NOPULL;
  g.Speed = GPIO_SPEED_FREQ_LOW;
  g.Alternate = GPIO_AF1_TIM3;
  HAL_GPIO_Init(GPIOA, &g);
  pwmTop = HAL_RCC_GetPCLK1Freq() / PWM_HZ;    // APB prescaler 1: timer clock = PCLK
  TIM3->CR1 = 0;
  TIM3->PSC = 0;
  TIM3->ARR = pwmTop - 1;
  TIM3->CCR1 = 0;
  TIM3->CCR2 = 0;
  TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE | (6u << TIM_CCMR1_OC2M_Pos) | TIM_CCMR1_OC2PE;  // PWM1
  TIM3->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E;
  TIM3->EGR = TIM_EGR_UG;
  TIM3->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;
  return pwmTop;
}

void pwmWrite(uint8_t channel, uint32_t compare) {
  if (channel == 1) TIM3->CCR1 = compare;
  else TIM3->CCR2 = compare;
}

// ---- motor current ---------------------------------------------------------------------------------------

void adcInit() {
  D_ISEN = pinNametoDigitalPin(PA_4);
  pinMode(D_ISEN, INPUT_ANALOG);
  analogReadResolution(12);
}

// analogRead() wants the analog pin name (PA4 = A2); the digital number from pinNametoDigitalPin() reads as no
// pin and returns 0.
uint32_t adcRead() { return (uint32_t)analogRead(PA4); }

// ---- identity --------------------------------------------------------------------------------------------

void uid(uint32_t out[3]) {
  out[0] = HAL_GetUIDw0();
  out[1] = HAL_GetUIDw1();
  out[2] = HAL_GetUIDw2();
}

uint16_t deviceId() { return uint16_t(HAL_GetDEVID()); }

// ---- reset -----------------------------------------------------------------------------------------------

void systemReset() {
  NVIC_SystemReset();
  while (true) {}
}

}  // namespace hw

// ---- watchdog --------------------------------------------------------------------------------------------
// The independent watchdog, about 0.5 s (LSI 32 kHz / 32, reload 500), as on the PY32 (py32/system_py32.cpp):
// a hang with the PWM running must not leave the motor driving until someone cuts the power. A watchdog reset
// puts every pin back to its reset state, so the motor coasts, and the module comes back unplaced. It stops
// with any reset, so the bus bootloader (which has none) runs without it.
//
// The Arduino core's main() calls serialEventRun() after every loop() and declares it weak for a sketch to
// override. This build has no core Serial, so there are no serial events to dispatch and it carries the
// watchdog instead: started on the first pass, after setup(), and fed on every pass after that. The longest
// wait inside loop() is an enumeration reply slot (up to 14 ms). (The core declares it in namespace arduino; a
// definition outside it links without error and is never called.)
void arduino::serialEventRun(void) {
  static bool started = false;
  if (started) { IWDG->KR = 0xAAAA; return; }
  started = true;
  __HAL_RCC_DBGMCU_CLK_ENABLE();
  __HAL_DBGMCU_FREEZE_IWDG();                  // a debugger halt doesn't reset the chip
  IWDG->KR = 0xCCCC;                           // start (the chip starts the LSI for it)
  IWDG->KR = 0x5555;                           // unlock PR / RLR
  IWDG->PR = 3;                                // /32: 1 kHz
  IWDG->RLR = 500;                             // ~0.5 s
  const uint32_t t0 = ::millis();
  while (IWDG->SR && ::millis() - t0 < 50) {}  // bounded, so a clock fault can't hang start-up
  IWDG->KR = 0xAAAA;
}
#endif
