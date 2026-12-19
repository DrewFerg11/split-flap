#pragma once

#include <functional>
#include <string>
#include <vector>
#include "ha_discovery.h"

namespace sfctl {
class Runtime;
namespace ha {

// Register from App::begin. Callbacks run on the controller console task.
class Entities {
 public:
  using Getter = std::function<std::string()>;
  using Setter = std::function<void(const std::string &)>;
  using OptionsGetter = std::function<std::vector<std::string>()>;
  bool add(Type type, const char *id, const char *name, Getter get = {}, Setter set = {},
           JsonObjectConst options = {});
  // A select whose choices change while running (e.g. the games being played). Read about once a second
  // on the console task; a change updates the web page and is published to Home Assistant again. An empty
  // list means "no answer now": the choices stay as they were.
  bool dynamicOptions(const char *id, OptionsGetter get);
};

bool begin(const char *model);
bool connected();
void addControllerEntities(Runtime &runtime);
bool serviceConsole(Runtime &runtime, bool &stopCycle);
void serviceDisplay(Runtime &runtime);
void settings(JsonObject output);
bool configure(JsonObjectConst input);
bool console(const std::string &line);

// The same entities on the web UI's App page: every entity with its latest value ("group" is "app" for the
// ones an App registered, "controller" for the rest), and a command sent as Home Assistant would send it.
void controls(JsonObject output);
const char *command(const std::string &id, const std::string &value);  // nullptr when queued, else why not

}  // namespace ha
}  // namespace sfctl
