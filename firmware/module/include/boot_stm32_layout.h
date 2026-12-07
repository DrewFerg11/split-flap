#pragma once

#include "module_boot_image.h"

namespace moduleBoot {

constexpr uint32_t FLASH_ADDRESS = 0x08000000;
constexpr uint32_t APPLICATION = FLASH_ADDRESS + 0x2000;
constexpr uint32_t METADATA = FLASH_ADDRESS + 0xf800;
constexpr uint32_t CAPACITY = METADATA - APPLICATION;
constexpr uint32_t RAM_BASE = 0x20000000;
constexpr uint32_t RAM_SIZE = 8184;
constexpr uint16_t VERSION = 1;
constexpr uint16_t REVISION = 2;
constexpr uint32_t REQUEST = 0x53464254;

inline volatile uint32_t *mailbox() {
  return reinterpret_cast<volatile uint32_t *>(RAM_BASE + RAM_SIZE);
}

inline bool applicationImage(uint16_t chip, sfbus::update::Image &image) {
  return sfbus::update::bootable(reinterpret_cast<const uint8_t *>(METADATA),
      reinterpret_cast<const uint8_t *>(APPLICATION), CAPACITY,
      {APPLICATION, RAM_BASE, RAM_SIZE, chip, REVISION}, image);
}

}  // namespace moduleBoot
