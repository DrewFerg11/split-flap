// Preflight a stored module image without loading the payload into RAM.
#pragma once

#include "module_update.h"

namespace sfctl {

template <typename Read>
sfbus::update::Validation inspectModuleImage(size_t length, uint32_t capacity, Read read,
                                            sfbus::update::Image &image) {
  using namespace sfbus::update;
  uint8_t bytes[CHUNK_BYTES];
  static_assert(HEADER_BYTES <= sizeof bytes, "Image header must fit in one block");
  Image candidate{};
  if (length < HEADER_BYTES || !read(0, bytes, HEADER_BYTES) ||
      !parseImage(bytes, HEADER_BYTES, candidate) || length - HEADER_BYTES != candidate.size)
    return Validation::invalid;
  if (candidate.size > capacity) return Validation::tooLarge;

  uint32_t crc = 0;
  for (size_t offset = HEADER_BYTES; offset < length;) {
    const size_t remaining = length - offset;
    const size_t count = remaining < sizeof bytes ? remaining : sizeof bytes;
    if (!read(offset, bytes, count)) return Validation::invalid;
    crc = crc32(bytes, count, crc);
    offset += count;
  }
  if (crc != candidate.crc) return Validation::badCrc;
  image = candidate;
  return Validation::ok;
}

}  // namespace sfctl
