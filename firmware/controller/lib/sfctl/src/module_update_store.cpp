#include "module_update_store.h"
#include "module_update_image.h"
#include <LittleFS.h>

namespace sfctl {

static bool readAt(fs::File &file, size_t offset, uint8_t *bytes, size_t length) {
  return file.seek(offset, fs::SeekSet) && file.read(bytes, length) == length;
}

sfbus::update::Validation openModuleImage(const char *path, uint32_t capacity,
                                          fs::File &file, sfbus::update::Image &image) {
  using namespace sfbus::update;
  auto input = LittleFS.open(path, "r");
  if (!input || input.isDirectory()) return Validation::invalid;
  const auto status = inspectModuleImage(input.size(), capacity,
      [&](size_t offset, uint8_t *bytes, size_t length) { return readAt(input, offset, bytes, length); },
      image);
  if (status == Validation::ok) file = input;
  return status;
}

bool readModulePayload(void *context, uint32_t offset, uint8_t *bytes, size_t length) {
  auto &file = *static_cast<fs::File *>(context);
  constexpr auto header = sfbus::update::HEADER_BYTES;
  const size_t size = file.size();
  if (size < header || offset > size - header || length > size - header - offset) return false;
  return readAt(file, header + offset, bytes, length);
}

}  // namespace sfctl
