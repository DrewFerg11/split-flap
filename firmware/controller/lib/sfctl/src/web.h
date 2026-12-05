#pragma once

namespace sfctl {
class App;

namespace web {
bool begin(App *application);
bool serviceConsole();
bool occupiesHttpPort();
}  // namespace web
}  // namespace sfctl
