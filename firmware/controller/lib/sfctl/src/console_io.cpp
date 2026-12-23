#include "console_io.h"

#ifndef SFCTL_COOPERATIVE
#include <driver/gpio.h>
#include "write_gate.h"

namespace sfctl {

#if ARDUINO_USB_CDC_ON_BOOT
namespace {

// Serial is the core's HWCDC here (ARDUINO_USB_MODE=1). It gives up on a write after 20 of these without progress
// (HWCDC::write, max_consec_timeouts, in Arduino-ESP32 3.3.12): 200 ms, where the default of 100 ms takes 2 s.
// Not 0: it would then cut off any output longer than its buffer while a PC is reading.
constexpr uint32_t USB_TIMEOUT_MS = 10;
WriteGate usbGate;

size_t writeUsb(const uint8_t *buffer, size_t size) {
  if (usbGate.isStalled() && !usbGate.open(size, static_cast<bool>(Serial), Serial.availableForWrite(), millis())) return 0;
  const size_t sent = Serial.write(buffer, size);
  const bool whole = sent >= size;
  usbGate.wrote(whole, whole ? 0 : Serial.availableForWrite(), millis());
  return sent;
}

}  // namespace

// USB-CDC is Serial; UART0 is Serial0. Input from both is read in turn (a line typed on both at once mixes).
void ConsoleMirror::begin(unsigned long baud) {
  Serial.begin(baud);
  Serial.setTxTimeoutMs(USB_TIMEOUT_MS);
  Serial0.begin(baud);
  // With nothing on the dev board's UART port, RX would float and feed noise into the console.
  gpio_pullup_en(gpio_num_t(SOC_RX0));
}

size_t ConsoleMirror::write(uint8_t byte) {
  const size_t uart = Serial0.write(byte);
  const size_t usb = writeUsb(&byte, 1);
  return max(uart, usb);
}

size_t ConsoleMirror::write(const uint8_t *buffer, size_t size) {
  const size_t uart = Serial0.write(buffer, size);
  const size_t usb = writeUsb(buffer, size);
  return max(uart, usb);
}

int ConsoleMirror::available() { return Serial.available() + Serial0.available(); }
int ConsoleMirror::read() { return Serial.available() ? Serial.read() : Serial0.read(); }
int ConsoleMirror::peek() { return Serial.available() ? Serial.peek() : Serial0.peek(); }

void ConsoleMirror::flush() {
  Serial.flush();
  Serial0.flush();
}
#else
// Serial is already UART0 on boards without native USB-CDC.
void ConsoleMirror::begin(unsigned long baud) { Serial.begin(baud); }
size_t ConsoleMirror::write(uint8_t byte) { return Serial.write(byte); }
size_t ConsoleMirror::write(const uint8_t *buffer, size_t size) { return Serial.write(buffer, size); }
int ConsoleMirror::available() { return Serial.available(); }
int ConsoleMirror::read() { return Serial.read(); }
int ConsoleMirror::peek() { return Serial.peek(); }
void ConsoleMirror::flush() { Serial.flush(); }
#endif

}  // namespace sfctl

sfctl::ConsoleMirror Console;
#endif
