// Hardware-independent application image and chunk validation for module updates.
#pragma once

#include <stddef.h>
#include <stdint.h>
#include "sfbus.h"

namespace sfbus::update {

// Wire/file integers are little-endian. The application starts after this header.
constexpr size_t HEADER_BYTES = 20;
constexpr size_t CHUNK_BYTES = 64;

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

enum class Validation : uint8_t {
  ok = 0, invalid = 1, incompatible = 2, tooLarge = 3, downgrade = 4, badCrc = 5,
};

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

// Wire payloads use little-endian fields, like the rest of sfbus.
// One nonzero transfer ID is shared by all addressed BEGINs for a broadcast image.
// DATA, END, QUERY and COMMIT apply only to the matching active transfer.
// Retrying BEGIN with the same ID and identical supported fields preserves progress.
// A valid BEGIN with a different ID replaces the active transfer.
// Send undefined flag bits as zero. Receivers ignore them.
constexpr uint8_t ALLOW_DOWNGRADE = 1;

struct __attribute__((packed)) BeginMsg {
  uint32_t transfer;
  uint32_t size;
  uint32_t crc;
  uint32_t version;
  uint16_t chip;
  uint16_t revision;
  uint8_t flags;
};

// DATA sends this prefix followed by 1..CHUNK_BYTES bytes.
struct __attribute__((packed)) DataPrefix {
  uint32_t transfer;
  uint32_t offset;
};

struct __attribute__((packed)) TransferMsg { uint32_t transfer; };

// Validation results retain their values on the wire. Protocol-only results follow.
enum class Result : uint8_t {
  ok = uint8_t(Validation::ok),
  invalid = uint8_t(Validation::invalid),
  incompatible = uint8_t(Validation::incompatible),
  tooLarge = uint8_t(Validation::tooLarge),
  downgrade = uint8_t(Validation::downgrade),
  badCrc = uint8_t(Validation::badCrc),
  noTransfer = 6,
  missingData = 7,
  flashError = 8,
};

struct __attribute__((packed)) ReplyMsg { uint32_t transfer; Result result; };

struct __attribute__((packed)) QueryReply {
  ReplyMsg reply;
  uint32_t offset;
  uint32_t size;
};

static_assert(sizeof(BeginMsg) == 21 && sizeof(BeginMsg) <= MAX_PAYLOAD, "BEGIN wire size");
static_assert(sizeof(DataPrefix) == 8 && sizeof(DataPrefix) + CHUNK_BYTES <= MAX_PAYLOAD,
              "DATA wire size");
static_assert(sizeof(TransferMsg) == 4 && sizeof(ReplyMsg) == 5 && sizeof(QueryReply) == 13,
              "Update request and reply wire sizes");

// The flash port owns writes and calls record() only after it successfully stores a chunk.
template <size_t MaxChunks>
class Chunks {
 public:
  static constexpr bool fits(uint32_t size) {
    return size && (size - 1) / CHUNK_BYTES < MaxChunks;
  }

  bool begin(uint32_t size) {
    bytes = 0;
    if (!fits(size)) return false;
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

  bool stored(uint32_t offset) const {
    if (offset >= bytes || offset % CHUNK_BYTES) return false;
    const auto index = offset / CHUNK_BYTES;
    return present[index / 8] & (1u << (index % 8));
  }

 private:
  static_assert(MaxChunks > 0, "Chunk tracker needs storage");
  uint8_t present[(MaxChunks + 7) / 8]{};
  uint32_t bytes = 0;

  uint32_t advance(uint32_t offset) const {
    return bytes - offset < CHUNK_BYTES ? bytes : offset + CHUNK_BYTES;
  }
};

// Track only the active transfer. The flash port prepares the slot and stores
// the chunks. A failed write remains missing so it can be retried.
template <size_t MaxChunks>
class Receiver {
 public:
  template <typename Prepare>
  Result begin(BeginMsg msg, uint32_t capacity, uint16_t chip, uint16_t revision,
               uint32_t installed, Prepare prepare) {
    if (!msg.transfer) return Result::invalid;
    msg.flags &= ALLOW_DOWNGRADE;
    if (msg.transfer == active.transfer)
      return memcmp(&msg, &active, sizeof msg) == 0 ? Result::ok : Result::invalid;

    const Image image{msg.size, msg.crc, msg.version, msg.chip, msg.revision};
    const auto target = validateTarget(image, capacity, chip, revision, installed,
                                       msg.flags & ALLOW_DOWNGRADE);
    if (target != Validation::ok) return static_cast<Result>(target);
    if (!Chunks<MaxChunks>::fits(msg.size)) return Result::tooLarge;

    // A failed prepare may have modified the slot, invalidating prior progress.
    active = {};
    committed = false;
    if (!prepare(image)) return Result::flashError;
    chunks.begin(msg.size);
    active = msg;
    return Result::ok;
  }

  template <typename Store>
  Result data(DataPrefix msg, const uint8_t *bytes, size_t length, Store store) {
    if (!msg.transfer || msg.transfer != active.transfer) return Result::noTransfer;
    if (!chunks.valid(msg.offset, length)) return Result::invalid;
    if (chunks.stored(msg.offset)) return Result::ok;
    if (!store(msg.offset, bytes, length)) return Result::flashError;
    chunks.record(msg.offset, length);
    return Result::ok;
  }

  QueryReply query(uint32_t transfer) const {
    if (!transfer || transfer != active.transfer) return {{transfer, Result::noTransfer}, 0, 0};
    const auto missing = chunks.missing();
    return {{transfer, Result::ok}, missing.offset, missing.size};
  }

  // Verify the bytes read back from flash before publishing bootable metadata.
  // The flash port must keep the image unbootable if publication fails.
  // The bootloader must independently verify the image on boot.
  template <typename Read, typename Publish>
  Result commit(uint32_t transfer, Read read, Publish publish) {
    if (!transfer || transfer != active.transfer) return Result::noTransfer;
    if (committed) return Result::ok;
    if (!chunks.complete()) return Result::missingData;

    uint8_t bytes[CHUNK_BYTES];
    uint32_t crc = 0;
    for (uint32_t offset = 0; offset < active.size;) {
      const uint32_t remaining = active.size - offset;
      const size_t length = remaining < CHUNK_BYTES ? remaining : CHUNK_BYTES;
      if (!read(offset, bytes, length)) return Result::flashError;
      crc = crc32(bytes, length, crc);
      offset += length;
    }
    if (crc != active.crc) return Result::badCrc;

    const Image image{active.size, active.crc, active.version, active.chip, active.revision};
    if (!publish(image)) return Result::flashError;
    committed = true;
    return Result::ok;
  }

 private:
  BeginMsg active{};
  Chunks<MaxChunks> chunks;
  bool committed = false;
};

}  // namespace sfbus::update
