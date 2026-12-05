#pragma once

#include <ArduinoJson.h>
#include "board_policy.h"

namespace sfctl {
struct Pins;

namespace carrier {

struct Snapshot {
  Power power;
  RailState rail = RailState::unknown;
  uint32_t losses = 0;
  bool alert = false, temperatureValid = false;
  int16_t temperatureCentiC = 0;
  uint8_t fan = 0;
};

struct Modules {
  uint8_t found = 0, faulted = 0, homed = 0, selected = 0;
  uint16_t row = 0;
};

bool begin(const Pins &pins);
Snapshot snapshot();
void status(JsonObject output);
void settings(JsonObject output);
bool configure(JsonObjectConst input);
uint8_t statusLedDuty();
Action nextAction();
void publishModules(const Modules &modules);
void message(const char *text);
const char *railName(RailState state);

}  // namespace carrier
}  // namespace sfctl
