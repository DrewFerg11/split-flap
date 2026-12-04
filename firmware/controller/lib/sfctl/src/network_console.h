#pragma once

#include <Arduino.h>
#include <string>
#include "network_serial.h"

namespace sfctl {

class NetworkConsole {
 public:
  template <typename Function>
  void feed(uint8_t byte, bool lineEmpty, Function text) {
    decoder.feed(byte, lineEmpty, text, [this](uint8_t version, uint8_t type, const uint8_t *data, size_t len, bool checksum) {
      packet(version, type, data, len, checksum);
    });
  }

  static bool command(const std::string &line);
  void service();

 private:
  void packet(uint8_t version, uint8_t type, const uint8_t *data, size_t len, bool checksum);
  NetworkSerial decoder;
  bool waiting = false;
  uint32_t started = 0, token = 0, scanStarted = 0, scanToken = 0;
  bool waitingScan = false;
};

}  // namespace sfctl
