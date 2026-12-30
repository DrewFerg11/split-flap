#pragma once

#include <ArduinoJson.h>
#include "board_policy.h"
#include "board_profile.h"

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
  // Boards with a module power switch (controller-direct, controller-mini).
  bool hasSwitch = false, moduleValid = false;
  const char *switchState = "off";
  float moduleVolts = 0;
  PowerFault fault = PowerFault::none;   // also set on a board that wasn't recognised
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
// Switches the modules' 12 V. Returns why not, or nullptr. A cycle waits until the modules have really lost power.
const char *modulePower(PowerCommand command);
void printBoard();
// The limit on how many motors start at once: controller-direct and controller-mini, kept over restarts, on by default.
const char *setMotorLimit(bool on);   // returns why not, or nullptr
void printMotorLimit();
uint8_t statusLedDuty();
Action nextAction();
void publishModules(const Modules &modules);
void message(const char *text);
const char *railName(RailState state);

}  // namespace carrier
}  // namespace sfctl
