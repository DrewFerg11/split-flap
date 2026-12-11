// Hardware-free helpers for flash that programs whole pages (the PY32F003: 128-byte pages, 4 KB sectors).
// The bus delivers 64-byte chunks in any order and may repeat them, so each chunk is merged into a copy of
// its page and the page is rewritten. The native tests cover these; the bootloader supplies the flash.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace flashPage {

enum class Action : uint8_t { none, program, eraseAndProgram };

// Copies `current` (one page) to `merged`, writes `length` bytes at `offset` into it and says what the flash
// needs: nothing (the page already holds these bytes), a program (the page is blank) or an erase first.
// A page can only be programmed from the erased state, so any other change needs the erase.
inline Action merge(const uint8_t *current, size_t pageBytes, size_t offset, const uint8_t *bytes,
                    size_t length, uint8_t *merged) {
  memcpy(merged, current, pageBytes);
  memcpy(merged + offset, bytes, length);
  if (memcmp(merged, current, pageBytes) == 0) return Action::none;
  for (size_t i = 0; i < pageBytes; ++i)
    if (current[i] != 0xFF) return Action::eraseAndProgram;
  return Action::program;
}

// Erases [start, end) with whole sectors where a sector fits and is aligned, and single pages elsewhere.
// erase(address, sector) returns false on a flash error, which stops the walk. start and end are page aligned.
template <typename Erase>
bool eraseRange(uint32_t start, uint32_t end, uint32_t pageBytes, uint32_t sectorBytes, Erase erase) {
  for (uint32_t address = start; address < end;) {
    const bool sector = address % sectorBytes == 0 && end - address >= sectorBytes;
    if (!erase(address, sector)) return false;
    address += sector ? sectorBytes : pageBytes;
  }
  return true;
}

}  // namespace flashPage
