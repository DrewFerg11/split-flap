#pragma once

#include <stdint.h>

namespace sfctl {
class App;

namespace web {
bool begin(App *application);
bool serviceConsole();
// Binds the UID of the module at address to the board.json cell. With expectedUid, refuses unless that is the
// module answering there (placement may have moved it since the caller saw the address).
const char *mapModule(uint8_t address, uint16_t row, uint16_t column, const char *expectedUid = nullptr);
bool occupiesHttpPort();
// Pushes the module list to open event streams soon (module firmware state changed). Any task.
void notifyModules();
}  // namespace web
}  // namespace sfctl
