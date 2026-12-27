// PY32F003 implementation of the module hardware seam (include/hw.h), for module board v0.3
// (pcb/module-board, pin map in design/DESIGN-v0.3.md). Register level, no vendor HAL.
//
//   PB5  LED                      PA6/PA7 ENC_A/B   TIM3 encoder mode (AF1), 16-bit, extended here to 32
//   PB6  MOT_IN1  TIM1_CH3 (AF1)  PF0 MOT_IN2       TIM14_CH1 (AF2)
//   PA5  ISEN_ADC ADC_IN5         PA12 HALL         EXTI12 (low = magnet)
//   PA0  ENUM_IN                  PA1 ENUM_OUT
#ifdef SFBUS_PY32
#include "py32f003x8.h"
#include "hw.h"
#include "motion.h"

namespace sys {
extern volatile uint32_t ms;
}

namespace {

const uint32_t PWM_HZ = 20000;
const uint32_t TICKS_PER_US = 24;              // SysTick runs from the 24 MHz HCLK

enum Mode : uint32_t { INPUT = 0, OUTPUT = 1, ALT = 2, ANALOG = 3 };
enum Pull : uint32_t { NOPULL = 0, PULLUP = 1, PULLDOWN = 2 };

void pinMode(GPIO_TypeDef *port, uint32_t pin, Mode mode, Pull pull = NOPULL, uint32_t af = 0) {
  if (mode == ALT) port->AFR[pin >> 3] = (port->AFR[pin >> 3] & ~(0xFu << 4 * (pin & 7))) | (af << 4 * (pin & 7));
  port->PUPDR = (port->PUPDR & ~(3u << 2 * pin)) | (pull << 2 * pin);
  port->MODER = (port->MODER & ~(3u << 2 * pin)) | (mode << 2 * pin);
}

void (*hallCallback)() = nullptr;

// TIM3 is 16 bits: encRaw() adds the signed change since the last read to a 32-bit count. It is called every
// loop() and from the hall interrupt, far more often than 32768 counts can pass.
int32_t encCount = 0;
uint16_t encLast = 0;

}  // namespace

extern "C" void EXTI4_15_IRQHandler(void) {
  if (EXTI->PR & (1u << 12)) {
    EXTI->PR = 1u << 12;
    if (hallCallback) hallCallback();
  }
}

namespace hw {

// ---- time ------------------------------------------------------------------------------------------------

uint32_t millis() { return sys::ms; }

uint32_t micros() {
  uint32_t m, v;
  do {
    m = sys::ms;
    v = SysTick->VAL;
  } while (m != sys::ms);
  if (SCB->ICSR & SCB_ICSR_PENDSTSET_Msk && v > SysTick->LOAD / 2) m++;   // wrapped, interrupt not yet run
  return m * 1000 + (SysTick->LOAD - v) / TICKS_PER_US;
}

void delayMicroseconds(uint32_t us) {
  const uint32_t t0 = micros();
  while (micros() - t0 < us) {}
}

// ---- LED -------------------------------------------------------------------------------------------------

void ledInit() { RCC->IOPENR |= RCC_IOPENR_GPIOBEN; pinMode(GPIOB, 5, OUTPUT); }
void ledSet(bool on) { GPIOB->BSRR = on ? (1u << 5) : (1u << 21); }

// ---- ENUM ------------------------------------------------------------------------------------------------

bool enumIn() { return GPIOA->IDR & (1u << 0); }
void enumOut(bool on) { GPIOA->BSRR = on ? (1u << 1) : (1u << 17); }
bool enumOutHigh() { return GPIOA->ODR & (1u << 1); }

void enumInit() {
  RCC->IOPENR |= RCC_IOPENR_GPIOAEN;
  pinMode(GPIOA, 0, INPUT, PULLDOWN);          // ENUM_IN (R5 100 k pull-down on the board as well)
  enumOut(false);                              // ENUM_OUT low until this module is placed
  pinMode(GPIOA, 1, OUTPUT);
}

// ---- encoder ---------------------------------------------------------------------------------------------

void encInit() {
  RCC->IOPENR |= RCC_IOPENR_GPIOAEN;
  RCC->APBENR1 |= RCC_APBENR1_TIM3EN;
  pinMode(GPIOA, 6, ALT, NOPULL, 1);           // 10 k pull-ups on the board
  pinMode(GPIOA, 7, ALT, NOPULL, 1);
  TIM3->CR1 = 0;
  TIM3->PSC = 0;
  TIM3->ARR = 0xFFFF;
  TIM3->CCMR1 = (1u << 0) | (1u << 8) | (0x3u << 4) | (0x3u << 12);   // TI1/TI2, filter 8 samples
  TIM3->CCER = 0;
  TIM3->SMCR = 3;                              // encoder mode 3: both edges of both inputs
  TIM3->CNT = 0;
  TIM3->CR1 = TIM_CR1_CEN;
}

int32_t encRaw() {
  const uint32_t primask = __get_PRIMASK();
  __disable_irq();
  const uint16_t now = (uint16_t)TIM3->CNT;
  encCount = motion::extend16(encCount, encLast, now);
  encLast = now;
  const int32_t c = encCount;
  __set_PRIMASK(primask);
  return c;
}

void encZero() {
  const uint32_t primask = __get_PRIMASK();
  __disable_irq();
  TIM3->CNT = 0;
  encLast = 0;
  encCount = 0;
  __set_PRIMASK(primask);
}

// ---- hall ------------------------------------------------------------------------------------------------

void hallInit(void (*onFalling)()) {
  RCC->IOPENR |= RCC_IOPENR_GPIOAEN;
  pinMode(GPIOA, 12, INPUT);                   // R13 10 k pull-up on the board
  hallCallback = onFalling;
  EXTI->FTSR |= 1u << 12;                      // EXTI lines 9-15 are fixed to port A
  EXTI->PR = 1u << 12;
  EXTI->IMR |= 1u << 12;
  NVIC_SetPriority(EXTI4_15_IRQn, 1);
  NVIC_EnableIRQ(EXTI4_15_IRQn);
}

bool hallActive() { return !(GPIOA->IDR & (1u << 12)); }

// ---- motor PWM -------------------------------------------------------------------------------------------
// Channel 1 = MOT_IN1 = TIM1_CH3 on PB6, channel 2 = MOT_IN2 = TIM14_CH1 on PF0. Both timers run from the
// 24 MHz PCLK with the same period. A compare of 'period' holds the output high (PWM mode 1, CCR > ARR).

static uint32_t pwmTop;

uint32_t pwmInit() {
  RCC->IOPENR |= RCC_IOPENR_GPIOBEN | RCC_IOPENR_GPIOFEN;
  RCC->APBENR2 |= RCC_APBENR2_TIM1EN | RCC_APBENR2_TIM14EN;

  // Both driver inputs low (coast) before the timers own the pins.
  GPIOB->BSRR = 1u << (6 + 16);
  GPIOF->BSRR = 1u << (0 + 16);
  pinMode(GPIOB, 6, OUTPUT);
  pinMode(GPIOF, 0, OUTPUT);

  pwmTop = SystemCoreClock / PWM_HZ;

  TIM1->CR1 = 0;
  TIM1->PSC = 0;
  TIM1->ARR = pwmTop - 1;
  TIM1->CCR3 = 0;
  TIM1->CCMR2 = (6u << TIM_CCMR2_OC3M_Pos) | TIM_CCMR2_OC3PE;    // PWM mode 1
  TIM1->CCER = TIM_CCER_CC3E;
  TIM1->BDTR = TIM_BDTR_MOE;                   // advanced timer: outputs stay off without MOE
  TIM1->EGR = TIM_EGR_UG;
  TIM1->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;

  TIM14->CR1 = 0;
  TIM14->PSC = 0;
  TIM14->ARR = pwmTop - 1;
  TIM14->CCR1 = 0;
  TIM14->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;
  TIM14->CCER = TIM_CCER_CC1E;
  TIM14->EGR = TIM_EGR_UG;
  TIM14->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;

  pinMode(GPIOB, 6, ALT, NOPULL, 1);           // TIM1_CH3
  pinMode(GPIOF, 0, ALT, NOPULL, 2);           // TIM14_CH1
  return pwmTop;
}

void pwmWrite(uint8_t channel, uint32_t compare) {
  if (channel == 1) TIM1->CCR3 = compare;
  else TIM14->CCR1 = compare;
}

// ---- motor current ---------------------------------------------------------------------------------------

// The converter reads anything below about 10 counts as 0, which hides a normal move (about 4 to 12 counts).
// PA5's pull-up, working against R8 (1k) and the sense resistor, lifts the input to about 60 counts; the level
// seen while the driver coasts is then subtracted.
static uint32_t restX16;                       // resting level x 16
static uint32_t coastReads;                    // readings since the driver started coasting

static bool adcConvert(uint32_t &raw) {
  // The converter disables itself after each single conversion, so it is enabled again every time. It needs
  // 8 ADC clocks (1.3 us) before the start (Puya AN1011).
  ADC1->CR |= ADC_CR_ADEN;
  delayMicroseconds(3);
  ADC1->CR |= ADC_CR_ADSTART;
  const uint32_t t0 = micros();
  while (!(ADC1->ISR & ADC_ISR_EOC)) {
    if (micros() - t0 > 100) return false;
  }
  raw = ADC1->DR & 0xFFF;                      // reading DR clears EOC
  return true;
}

// Call after pwmInit(): the first resting level is taken here, with the driver coasting.
void adcInit() {
  RCC->IOPENR |= RCC_IOPENR_GPIOAEN;
  RCC->APBENR2 |= RCC_APBENR2_ADCEN;
  pinMode(GPIOA, 5, INPUT, PULLUP);            // ANALOG mode would disconnect the pull-up
  ADC1->CR = 0;
  ADC1->CFGR2 = 2u << ADC_CFGR2_CKMODE_Pos;    // PCLK / 4 = 6 MHz
  ADC1->CFGR1 = 0;                             // 12-bit, right aligned, single conversion
  ADC1->SMPR = 5u << ADC_SMPR_SMP_Pos;         // 41.5 cycles
  ADC1->CHSELR = ADC_CHSELR_CHSEL5;
  ADC1->CR = ADC_CR_ADCAL;                     // calibrate while disabled
  const uint32_t t0 = millis();
  while ((ADC1->CR & ADC_CR_ADCAL) && millis() - t0 < 10) {}
  delayMicroseconds(1000);                     // C9 charges through R8 (100 us time constant)
  uint32_t raw = 0;
  restX16 = 0;
  for (int i = 0; i < 16; i++) if (adcConvert(raw)) restX16 += raw;
}

uint32_t adcRead() {
  uint32_t raw;
  if (!adcConvert(raw)) return 0;
  if (TIM1->CCR3 || TIM14->CCR1) {
    coastReads = 0;
  } else if (coastReads < 4) {
    coastReads++;                              // let the filter settle after the motor stops
  } else {
    // Follow slow drift while no current flows. A reading below rest wraps to a negative step (modulo 2^32).
    restX16 += raw - (restX16 + 8) / 16;
  }
  const uint32_t rest = (restX16 + 8) / 16;
  return raw > rest ? raw - rest : 0;
}

// ---- identity --------------------------------------------------------------------------------------------

void uid(uint32_t out[3]) {
  const volatile uint32_t *p = (const volatile uint32_t *)UID_BASE;
  out[0] = p[0];
  out[1] = p[1];
  out[2] = p[2];
}

// DEV_ID (IDCODE bits 11:0) reads 0 on the PY32F003, and 0 means "unavailable" in the bus protocol, so the
// PY32 reports IDCODE's low half-word (0x1000 on the v0.3 boards) instead. It differs from the STM32G031's
// 0x466, which is what the update path needs.
uint16_t deviceId() { return uint16_t(DBGMCU->IDCODE & 0xFFFF); }

// ---- reset -----------------------------------------------------------------------------------------------

void systemReset() {
  NVIC_SystemReset();
  while (true) {}
}

}  // namespace hw
#endif
