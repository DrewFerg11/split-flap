// PY32F003 UARTs for the module (src/usart.h), module board v0.3:
//   bus: USART2 on PA2 (TX) / PA3 (RX), AF4 -> GM3085E. DE on PA4 by GPIO: this USART has no hardware DE.
//   dbg: USART1 on PF1 (TX, AF8) / PB7 (RX, AF0) = J6 pads 6 / 7
// The PY32's USART has the SR/DR register layout (RXNE/TXE/TC in SR), not the ISR/RDR/TDR of the STM32G0.
#ifdef SFBUS_PY32
#include "py32f003x8.h"
#include "usart.h"

namespace {

struct Ring {
  volatile uint8_t buf[256];
  volatile uint8_t head = 0, tail = 0;
  void push(uint8_t b) { uint8_t h = head + 1; if (h != tail) { buf[head] = b; head = h; } }   // full: drop
  int pop() { if (head == tail) return -1; uint8_t b = buf[tail]; tail = tail + 1; return b; }
};

Ring busRx, dbgRx;

void rxIsr(USART_TypeDef *u, Ring &r) {
  uint32_t sr = u->SR;
  // Reading SR then DR clears RXNE and the error flags (ORE, FE, NE, PE) together.
  if (sr & (USART_SR_RXNE | USART_SR_ORE | USART_SR_FE | USART_SR_NE | USART_SR_PE)) {
    uint8_t b = (uint8_t)u->DR;
    if ((sr & USART_SR_RXNE) && !(sr & (USART_SR_FE | USART_SR_PE))) r.push(b);
  }
}

void pinAf(GPIO_TypeDef *port, uint32_t pin, uint32_t af, bool pullUp) {
  port->AFR[pin >> 3] = (port->AFR[pin >> 3] & ~(0xFu << 4 * (pin & 7))) | (af << 4 * (pin & 7));
  port->PUPDR = (port->PUPDR & ~(3u << 2 * pin)) | ((pullUp ? 1u : 0u) << 2 * pin);
  port->OSPEEDR |= 3u << 2 * pin;
  port->MODER = (port->MODER & ~(3u << 2 * pin)) | (2u << 2 * pin);
}

void start(USART_TypeDef *u, uint32_t baud, IRQn_Type irq) {
  u->CR1 = 0;
  u->CR2 = 0;
  u->CR3 = 0;
  u->BRR = SystemCoreClock / baud;             // 16x oversampling: 24 MHz / 250 kbaud = 96
  u->CR1 = USART_CR1_RXNEIE | USART_CR1_TE | USART_CR1_RE | USART_CR1_UE;
  NVIC_SetPriority(irq, 1);
  NVIC_EnableIRQ(irq);
}

void write(USART_TypeDef *u, const uint8_t *p, uint16_t n) {
  while (n--) {
    while (!(u->SR & USART_SR_TXE)) {}
    u->DR = *p++;
  }
  while (!(u->SR & USART_SR_TC)) {}
}

}  // namespace

extern "C" void USART2_IRQHandler(void) { rxIsr(USART2, busRx); }
extern "C" void USART1_IRQHandler(void) { rxIsr(USART1, dbgRx); }

void bus_init(uint32_t baud) {
  RCC->IOPENR |= RCC_IOPENR_GPIOAEN;
  RCC->APBENR1 |= RCC_APBENR1_USART2EN;
  GPIOA->BSRR = 1u << (4 + 16);                // DE low: receive (R2 100 k also holds it low through reset)
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 8)) | (1u << 8);
  pinAf(GPIOA, 2, 4, false);
  pinAf(GPIOA, 3, 4, true);                    // RO floats while this node transmits; R17 10 k pulls up too
  start(USART2, baud, USART2_IRQn);
}

int bus_read() { return busRx.pop(); }

void bus_write(const uint8_t *p, uint16_t n) {
  GPIOA->BSRR = 1u << 4;                       // DE high: driver on
  write(USART2, p, n);                         // returns after the last stop bit (TC)
  GPIOA->BSRR = 1u << (4 + 16);
}

void dbg_init(uint32_t baud) {
  RCC->IOPENR |= RCC_IOPENR_GPIOBEN | RCC_IOPENR_GPIOFEN;
  RCC->APBENR2 |= RCC_APBENR2_USART1EN;
  pinAf(GPIOF, 1, 8, false);                   // USART1_TX
  pinAf(GPIOB, 7, 0, true);                    // USART1_RX; pads may be unconnected
  start(USART1, baud, USART1_IRQn);
}

int dbg_read() { return dbgRx.pop(); }
void dbg_write(const uint8_t *p, uint16_t n) { write(USART1, p, n); }
#endif
