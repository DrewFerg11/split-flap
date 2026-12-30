// 16-bit big-endian registers, as on the INA226 and TMP117.
#pragma once

#include <Wire.h>

namespace sfctl::carrier {

constexpr uint8_t INA = 0x40;
constexpr uint8_t INA_CONFIG = 0x00, INA_SHUNT = 0x01, INA_BUS = 0x02, INA_CALIBRATION = 0x05, INA_MASK = 0x06,
                  INA_LIMIT = 0x07;

inline bool read16(uint8_t address, uint8_t reg, uint16_t &value) {
  Wire.beginTransmission(address);
  Wire.write(reg);
  if (Wire.endTransmission(false) || Wire.requestFrom(address, uint8_t(2)) != 2) return false;
  const auto high = uint16_t(Wire.read());
  value = (high << 8) | uint16_t(Wire.read());
  return true;
}

inline bool write16(uint8_t address, uint8_t reg, uint16_t value) {
  Wire.beginTransmission(address);
  Wire.write(reg);
  Wire.write(static_cast<uint8_t>(value >> 8));
  Wire.write(static_cast<uint8_t>(value));
  return Wire.endTransmission() == 0;
}

}  // namespace sfctl::carrier
