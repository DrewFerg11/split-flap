// The task behind the module power switch of controller-direct and controller-mini.
#pragma once

#include "board_services.h"

namespace sfctl::carrier {

// Holds the switch off and starts the task. publish() receives every reading, on that task.
bool beginModulePower(const Pins &pins, void (*publish)(const Snapshot &));
void requestModulePower(PowerCommand command);   // any task

}  // namespace sfctl::carrier
