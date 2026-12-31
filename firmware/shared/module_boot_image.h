// Check the image in the application slot before handing control to it.
#pragma once

#include "module_update.h"

namespace sfbus::update {

// Which bootloader started the application. The application is built without knowing: the bootloader is
// flashed once over SWD and stays, while applications come and go over the bus. So a bootloader (v2 and
// later) leaves this word in the mailbox as it starts the application: a tag in the top half, its version
// in the bottom. A v1 bootloader leaves zero there, which reads as version 1.
constexpr uint32_t HANDOVER_TAG = 0x42560000;   // "BV"; not the top half of the update request word

constexpr uint32_t handoverWord(uint16_t version) { return HANDOVER_TAG | version; }

constexpr uint16_t bootloaderVersionFrom(uint32_t word) {
  return (word & 0xffff0000u) == HANDOVER_TAG && (word & 0xffffu) ? uint16_t(word) : 1;
}

struct BootSlot {
  uint32_t applicationAddress;
  uint32_t ramAddress;
  uint32_t ramSize;
  uint16_t chip;
  uint16_t revision;
};

inline bool bootable(const uint8_t *header, const uint8_t *application, size_t capacity,
                     const BootSlot &slot, Image &image) {
  Image candidate{};
  if (!slot.chip || !slot.revision || !parseImage(header, HEADER_BYTES, candidate) ||
      candidate.size > capacity || candidate.chip != slot.chip ||
      candidate.revision != slot.revision) return false;

  const uint32_t stack = read32(application);
  const uint32_t reset = read32(application + 4);
  const uint32_t entry = reset & ~1u;
  if ((stack & 7u) || stack <= slot.ramAddress || stack - slot.ramAddress > slot.ramSize ||
      !(reset & 1u) || entry < slot.applicationAddress ||
      entry - slot.applicationAddress < 8 || entry - slot.applicationAddress >= candidate.size)
    return false;
  if (crc32(application, candidate.size) != candidate.crc) return false;
  image = candidate;
  return true;
}

}  // namespace sfbus::update
