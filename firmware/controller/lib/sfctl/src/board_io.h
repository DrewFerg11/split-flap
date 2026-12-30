// Which controller board the firmware runs on, and calibrated readings of its ADC1 pins.
#pragma once

#include <Arduino.h>
#include "board_profile.h"

namespace sfctl::carrier {

struct BoardId {
  Board board = Board::unknown;
  int millivolts = -1;    // GPIO3 at boot, -1 if it couldn't be read
  bool miniPin = false;   // GPIO11, read only when GPIO3 is in mini's band
};

// Reads the ID pins on the first call, which must come before any other pin is set up. defaultPins() makes it.
const BoardId &boardId();

// ADC1 only: Wi-Fi blocks ADC2. Attenuation is per pin, each with its own calibration.
enum class AdcRange : uint8_t { mv950, mv1750, mv3100 };
bool beginAdc(int gpio, AdcRange range, bool pullDown = false);
int adcMillivolts(int gpio);   // mean of a few conversions, -1 on failure

}  // namespace sfctl::carrier
