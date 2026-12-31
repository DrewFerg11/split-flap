// PY32F003x8 (module board v0.3) flash map for the bus bootloader (boot-py32) and the relocated application
// (app-py32). The same map as the STM32 v0.2 (boot_stm32_layout.h): bootloader 8 KB, application slot up to
// the metadata page, and the last 8 bytes of RAM as the mailbox across a software reset. The PY32 erases in
// 128-byte pages, so the metadata page is 0x0800F800-0x0800F87F.
#pragma once

#include "module_boot_image.h"

namespace moduleBoot {

constexpr uint32_t FLASH_ADDRESS = 0x08000000;
constexpr uint32_t APPLICATION = FLASH_ADDRESS + 0x2000;
constexpr uint32_t METADATA = FLASH_ADDRESS + 0xf800;
constexpr uint32_t CAPACITY = METADATA - APPLICATION;
constexpr uint32_t PAGE_BYTES = 128;
constexpr uint32_t SECTOR_BYTES = 4096;
constexpr uint32_t RAM_BASE = 0x20000000;
constexpr uint32_t RAM_SIZE = 8184;
// The bootloader's own version; an application reads the one it runs behind from the mailbox.
// 2: reset window (C_UPDATE_HOLD), C_UPDATE_EXIT, Ping reports no version for an invalid slot, version handover.
constexpr uint16_t VERSION = 2;
// The board revision is compiled into the bootloader, which is flashed once over SWD per board: a later PY32
// board revision gets its own bootloader build (DESIGN-v0.3).
constexpr uint16_t REVISION = 3;
constexpr uint32_t REQUEST = 0x53464254;
static_assert(sfbus::update::bootloaderVersionFrom(REQUEST) == 1 &&
              sfbus::update::bootloaderVersionFrom(sfbus::update::handoverWord(VERSION)) == VERSION,
              "the update request and the version handover share mailbox word 0");

static_assert(APPLICATION % SECTOR_BYTES == 0 && METADATA % PAGE_BYTES == 0, "PY32 erase alignment");

inline volatile uint32_t *mailbox() {
  return reinterpret_cast<volatile uint32_t *>(RAM_BASE + RAM_SIZE);
}

inline bool applicationImage(uint16_t chip, sfbus::update::Image &image) {
  return sfbus::update::bootable(reinterpret_cast<const uint8_t *>(METADATA),
      reinterpret_cast<const uint8_t *>(APPLICATION), CAPACITY,
      {APPLICATION, RAM_BASE, RAM_SIZE, chip, REVISION}, image);
}

}  // namespace moduleBoot
