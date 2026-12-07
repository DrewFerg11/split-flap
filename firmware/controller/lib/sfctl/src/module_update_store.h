// Open a firmware file from the mounted LittleFS volume and check its CRC.
#pragma once

#include <FS.h>
#include "module_update.h"

namespace sfctl {

// On success, retain the open file until the transfer's completion callback.
// Target compatibility and downgrade policy are checked separately for each module.
sfbus::update::Validation openModuleImage(const char *path, uint32_t capacity,
                                          fs::File &file, sfbus::update::Image &image);

// ModuleUpdateBus::Read adapter. Pass the address of the retained fs::File.
bool readModulePayload(void *context, uint32_t offset, uint8_t *bytes, size_t length);

}  // namespace sfctl
