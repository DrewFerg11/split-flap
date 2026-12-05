#pragma once

#include <array>
#include <cstdint>
#include <cstdio>
#include <cstring>

namespace sfctl {

using ModuleUid = std::array<uint32_t, 3>;

inline ModuleUid moduleUid(const uint32_t *words) {
  ModuleUid uid{};
  memcpy(uid.data(), words, sizeof uid);
  return uid;
}

inline void uidText(const ModuleUid &uid, char (&text)[27]) {
  snprintf(text, sizeof text, "%08lx-%08lx-%08lx", (unsigned long)uid[0],
           (unsigned long)uid[1], (unsigned long)uid[2]);
}

inline bool parseUid(const char *text, ModuleUid &uid) {
  if (!text || strlen(text) != 26 || text[8] != '-' || text[17] != '-') return false;
  ModuleUid parsed{};
  for (unsigned word = 0; word < 3; ++word) {
    for (unsigned digit = 0; digit < 8; ++digit) {
      const char ch = text[word * 9 + digit];
      if (ch >= '0' && ch <= '9') parsed[word] = parsed[word] * 16 + ch - '0';
      else if (ch >= 'a' && ch <= 'f') parsed[word] = parsed[word] * 16 + ch - 'a' + 10;
      else return false;
    }
  }
  if (parsed == ModuleUid{}) return false;
  uid = parsed;
  return true;
}

struct UidStorageKey {
  char space[14], key[13];

  explicit UidStorageKey(const ModuleUid &uid) {
    snprintf(space, sizeof space, "u%08lx%04lx", (unsigned long)uid[0], (unsigned long)(uid[1] >> 16));
    snprintf(key, sizeof key, "%04lx%08lx", (unsigned long)(uid[1] & 0xffff), (unsigned long)uid[2]);
  }
};

inline bool migrationAllowed(const ModuleUid &observed, const ModuleUid &previous) {
  return observed != ModuleUid{} && (previous == ModuleUid{} || observed == previous);
}

}  // namespace sfctl
