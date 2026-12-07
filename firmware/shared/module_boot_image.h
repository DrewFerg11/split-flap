// Check the image in the application slot before handing control to it.
#pragma once

#include "module_update.h"

namespace sfbus::update {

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
