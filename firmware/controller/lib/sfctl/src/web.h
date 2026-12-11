#pragma once

#include <stdint.h>

namespace sfctl {
class App;

namespace web {
bool begin(App *application);
bool serviceConsole();
const char *mapModule(uint8_t address, uint16_t row, uint16_t column);
bool occupiesHttpPort();
// Pushes the module list to open event streams soon (module firmware state changed). Any task.
void notifyModules();
}  // namespace web
}  // namespace sfctl
