// Hardware-free rules for the module images the controller keeps (LittleFS /modules) and for the web UI's
// module firmware actions: which file names are accepted, which image is the newest for a chip and board
// revision, when a module counts as out of date, and the typed confirmation an erase needs.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace sfctl::catalog {

constexpr size_t MAX_NAME = 32;   // including the terminating zero

// Image file names: 1-31 characters of letters, digits, '-', '_' and '.', ending ".sfp", no leading '.'.
inline bool validImageName(const char *name) {
  if (!name) return false;
  const size_t length = strlen(name);
  if (length < 5 || length >= MAX_NAME || name[0] == '.' || strcmp(name + length - 4, ".sfp")) return false;
  for (size_t i = 0; i < length; ++i) {
    const char c = name[i];
    const bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '-' ||
                    c == '_' || c == '.';
    if (!ok) return false;
  }
  return true;
}

struct ImageInfo {
  uint32_t version = 0;
  uint16_t chip = 0;
  uint16_t revision = 0;
};

// Index of the newest image for this chip and board revision, or -1. A tie keeps the first.
template <typename List>
int newest(const List &images, size_t count, uint16_t chip, uint16_t revision) {
  int best = -1;
  for (size_t i = 0; i < count; ++i) {
    const ImageInfo &image = images[i];
    if (image.chip != chip || image.revision != revision || !image.version) continue;
    if (best < 0 || image.version > static_cast<const ImageInfo &>(images[best]).version) best = int(i);
  }
  return best;
}

// A module is out of date when it has a bootloader (so it can be updated over the bus) and the controller
// holds a newer image for its chip and revision. A module without an application (version 0) counts too.
// A version below 0x100 (0.0.0-rc.N) is a development build put on by hand. With keepDev (the default) it isn't
// marked out of date by a release (0.1.0 and up), so Update outdated doesn't replace work in progress; turn it
// off (Modules page, Advanced) to let releases replace dev builds like any older version.
inline bool developmentBuild(uint32_t version) { return version && version < 0x100; }

inline bool outdated(uint16_t bootloaderVersion, uint32_t installed, const ImageInfo *newestImage, bool keepDev = true) {
  if (!bootloaderVersion || !newestImage) return false;
  if (keepDev && developmentBuild(installed) && !developmentBuild(newestImage->version)) return false;
  return newestImage->version > installed;
}

// The web UI's erase asks for "erase <address>", typed exactly (surrounding spaces ignored).
inline bool confirmsErase(const char *typed, unsigned address) {
  if (!typed) return false;
  while (*typed == ' ') ++typed;
  if (strncmp(typed, "erase ", 6)) return false;
  typed += 6;
  while (*typed == ' ') ++typed;
  unsigned value = 0;
  size_t digits = 0;
  while (*typed >= '0' && *typed <= '9' && digits < 4) value = value * 10 + unsigned(*typed++ - '0'), ++digits;
  while (*typed == ' ') ++typed;
  return digits && !*typed && value == address;
}

}  // namespace sfctl::catalog
