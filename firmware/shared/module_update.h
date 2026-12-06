// Hardware-independent application image and chunk validation for module updates.
#pragma once

#include <stddef.h>
#include <stdint.h>

namespace sfbus::update {

// Wire/file integers are little-endian. The application starts after this header.
constexpr size_t HEADER_BYTES = 20;
constexpr size_t CHUNK_BYTES = 64;  // aligned to flash pages with room for a four-byte offset

struct Image {
  uint32_t size;
  uint32_t crc;
  uint32_t version;
  uint16_t chip;
  uint16_t revision;
};

inline uint32_t crc32(const uint8_t *bytes, size_t size, uint32_t previous = 0) {
  uint32_t crc = ~previous;
  for (size_t i = 0; i < size; ++i) {
    crc ^= bytes[i];
    for (unsigned bit = 0; bit < 8; ++bit)
      crc = (crc >> 1) ^ ((crc & 1) ? 0xedb88320u : 0);
  }
  return ~crc;
}

inline uint32_t read32(const uint8_t *bytes) {
  return uint32_t(bytes[0]) | (uint32_t(bytes[1]) << 8) |
         (uint32_t(bytes[2]) << 16) | (uint32_t(bytes[3]) << 24);
}

inline bool parseImage(const uint8_t *bytes, size_t length, Image &image) {
  if (length < HEADER_BYTES || read32(bytes) != 0x31504653u) return false;  // SFP1
  const uint32_t target = read32(bytes + 16);
  image = {read32(bytes + 4), read32(bytes + 8), read32(bytes + 12),
           uint16_t(target), uint16_t(target >> 16)};
  return image.size >= 8 && image.version != 0;
}

enum class Validation { ok, invalid, incompatible, tooLarge, downgrade, badCrc };

inline Validation validateTarget(const Image &image, uint32_t capacity, uint16_t chip,
                                 uint16_t revision, uint32_t installed, bool allowDowngrade) {
  if (image.size < 8 || !image.version) return Validation::invalid;
  if (image.chip != chip || image.revision != revision) return Validation::incompatible;
  if (image.size > capacity) return Validation::tooLarge;
  if (!allowDowngrade && image.version < installed) return Validation::downgrade;
  return Validation::ok;
}

inline Validation validateImage(const uint8_t *bytes, size_t length, uint32_t capacity,
                                uint16_t chip, uint16_t revision, uint32_t installed,
                                bool allowDowngrade) {
  Image image{};
  if (!parseImage(bytes, length, image) || length - HEADER_BYTES != image.size)
    return Validation::invalid;
  const auto target = validateTarget(image, capacity, chip, revision, installed, allowDowngrade);
  if (target != Validation::ok) return target;
  return crc32(bytes + HEADER_BYTES, image.size) == image.crc ? Validation::ok : Validation::badCrc;
}

struct MissingRange { uint32_t offset, size; };

// The flash port owns writes and calls record() only after it successfully stores a chunk.
template <size_t MaxChunks>
class Chunks {
 public:
  bool begin(uint32_t size) {
    bytes = 0;
    if (!size || (size - 1) / CHUNK_BYTES >= MaxChunks) return false;
    for (auto &byte : present) byte = 0;
    bytes = size;
    return true;
  }

  bool valid(uint32_t offset, size_t length) const {
    if (offset >= bytes || offset % CHUNK_BYTES) return false;
    const uint32_t remaining = bytes - offset;
    return length == (remaining < CHUNK_BYTES ? remaining : CHUNK_BYTES);
  }

  bool record(uint32_t offset, size_t length) {
    if (!valid(offset, length)) return false;
    const auto index = offset / CHUNK_BYTES;
    present[index / 8] |= uint8_t(1u << (index % 8));
    return true;
  }

  MissingRange missing() const {
    uint32_t start = 0;
    while (start < bytes && stored(start)) start = advance(start);
    uint32_t end = start;
    while (end < bytes && !stored(end)) end = advance(end);
    return {start, end - start};
  }

  bool complete() const { return bytes && !missing().size; }

 private:
  static_assert(MaxChunks > 0, "Chunk tracker needs storage");
  uint8_t present[(MaxChunks + 7) / 8]{};
  uint32_t bytes = 0;

  uint32_t advance(uint32_t offset) const {
    return bytes - offset < CHUNK_BYTES ? bytes : offset + CHUNK_BYTES;
  }

  bool stored(uint32_t offset) const {
    const auto index = offset / CHUNK_BYTES;
    return present[index / 8] & (1u << (index % 8));
  }
};

}  // namespace sfbus::update
