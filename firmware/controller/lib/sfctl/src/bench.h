// Single-threaded entry point for hosts that supply Arduino peripherals.
#pragma once
#include "sfctl.h"

namespace sfctl {

#ifdef SFCTL_COOPERATIVE
bool beginBench(HardwareSerial &bus = defaultBus(), Pins pins = defaultPins());
void serviceBench();
#endif

}  // namespace sfctl
