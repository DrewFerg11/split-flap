// The controller's text console: every line printed or typed goes through Console.
//
// On the ESP32-S3 it mirrors the USB-CDC port (Serial) and UART0 (Serial0, GPIO43 TX / GPIO44 RX, the
// dev board's UART port) at 115200: output goes to both, input is read from either. UART0 is also where
// ESP-IDF prints its boot log, so a host with no USB-CDC device (QEMU) still reaches the console.
// A PC that is plugged in but reads nothing holds up the console once, for 200 ms; after that USB output is
// dropped until it reads again (write_gate.h). UART0 always gets everything.
// Always on, so the released image behaves the same on the bench, in the field and under emulation.
//
// The cooperative (native bench) build keeps the host shim's Serial.
#pragma once
#include <Arduino.h>

#ifdef SFCTL_COOPERATIVE
#define Console Serial
#else
namespace sfctl {

class ConsoleMirror : public Stream {
 public:
  void begin(unsigned long baud);
  size_t write(uint8_t byte) override;
  size_t write(const uint8_t *buffer, size_t size) override;
  int available() override;
  int read() override;
  int peek() override;
  void flush() override;
  using Print::write;
};

}  // namespace sfctl

extern sfctl::ConsoleMirror Console;
#endif
