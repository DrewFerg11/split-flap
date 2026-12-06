#pragma once

#include <functional>
#include "ha_discovery.h"

namespace sfctl {
class Runtime;
namespace ha {

// Register from App::begin. Callbacks run on the controller console task.
class Entities {
 public:
  using Getter = std::function<std::string()>;
  using Setter = std::function<void(const std::string &)>;
  bool add(Type type, const char *id, const char *name, Getter get = {}, Setter set = {},
           JsonObjectConst options = {});
};

bool begin(const char *model);
bool connected();
void addControllerEntities(Runtime &runtime);
bool serviceConsole(Runtime &runtime, bool &stopCycle);
void serviceDisplay(Runtime &runtime);
void settings(JsonObject output);
bool configure(JsonObjectConst input);
bool console(const std::string &line);

}  // namespace ha
}  // namespace sfctl
