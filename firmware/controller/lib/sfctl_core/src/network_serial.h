#pragma once

#include <stddef.h>
#include <stdint.h>
#include <string.h>
#include <string>

namespace sfctl {

inline constexpr char IMPROV_MAGIC[] = "IMPROV";

class NetworkSerial {
 public:
  // Recognize binary packets at the start of a console line. Replay a partial text prefix.
  template <typename Text, typename Packet>
  void feed(uint8_t byte, bool lineEmpty, Text text, Packet packet) {
    if (!used && (!lineEmpty || byte != 'I')) {
      text(byte);
      return;
    }
    if (used < 6 && byte != IMPROV_MAGIC[used]) {
      const size_t prefixLength = used;
      used = 0;
      for (size_t i = 0; i < prefixLength; ++i) text(IMPROV_MAGIC[i]);
      text(byte);
      return;
    }
    bytes[used++] = byte;
    if (used < 9 || used < size_t(bytes[8]) + 10) return;
    uint8_t checksum = 0;
    for (size_t i = 0; i + 1 < used; ++i) checksum += bytes[i];
    packet(bytes[6], bytes[7], bytes + 9, bytes[8], checksum == bytes[used - 1]);
    memset(bytes, 0, used);
    used = 0;
  }

 private:
  uint8_t bytes[265]{};
  size_t used = 0;
};

inline bool readCredential(std::string &out, const uint8_t *&data, size_t &len) {
  if (!len || *data >= len || memchr(data + 1, 0, *data)) return false;
  const uint8_t count = *data++;
  out.assign(reinterpret_cast<const char *>(data), count);
  data += count;
  len -= size_t(count) + 1;
  return true;
}

}  // namespace sfctl
