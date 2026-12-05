#pragma once

#include <algorithm>
#include <cstdint>

namespace sfctl::carrier {

inline constexpr uint16_t OFF_MV = 9000;
inline constexpr uint16_t ON_MV = 10500;
inline constexpr uint32_t RETURN_MS = 250;

// The low bit disables the bus and each transition invalidates already queued work.
inline uint32_t nextPowerGeneration(uint32_t current, bool powered) {
  return powered == bool(current & 1) ? current + 1 : current;
}

inline bool permitsBusJob(uint32_t current, uint32_t queued) {
  return !(current & 1) && current == queued;
}

enum class RailState : uint8_t { unknown, off, settling, on };

class Rail {
 public:
  RailState update(uint32_t now, bool valid, uint16_t mv) {
    if (!valid) {
      if (state == RailState::settling) state = RailState::off;
      return state;
    }
    if (mv <= OFF_MV) {
      state = RailState::off;
    } else if (state != RailState::on && mv >= ON_MV) {
      if (state != RailState::settling) {
        state = RailState::settling;
        since = now;
      } else if (now - since >= RETURN_MS) {
        state = RailState::on;
      }
    } else if (state != RailState::on) {
      state = RailState::off;
    }
    return state;
  }

 private:
  RailState state = RailState::unknown;
  uint32_t since = 0;
};

struct Power {
  bool voltageValid = false;
  bool currentValid = false;
  float volts = 0, amps = 0, watts = 0;
};

inline Power reading(bool voltageValid, uint16_t busCounts, bool shuntValid, int16_t shuntCounts,
                     uint32_t shuntMicroOhms) {
  Power result;
  result.voltageValid = voltageValid;
  if (voltageValid) result.volts = busCounts * 0.00125f;
  result.currentValid = voltageValid && shuntValid && shuntMicroOhms != 0;
  if (result.currentValid) {
    result.amps = shuntCounts * 2.5f / shuntMicroOhms;
    result.watts = result.amps * result.volts;
  }
  return result;
}

inline uint8_t fanDuty(bool enabled, bool temperatureValid, int16_t temperatureCentiC) {
  if (!enabled) return 0;
  if (!temperatureValid) return 255;
  if (temperatureCentiC < 3500) return 0;
  return std::min(255, 96 + (temperatureCentiC - 3500) * 159 / 1000);
}

enum class Page : uint8_t { status, wifi, power, modules, flaps, test, identify, reset, count };
enum class Action : uint8_t { none, clearError, setup, stop, scan, home, cycle, identify, nextModule, reset };

class Button {
 public:
  struct Event { bool released; uint32_t duration; };

  Event update(uint32_t now, bool pressed) {
    if (pressed != raw) {
      raw = pressed;
      changed = now;
    }
    if (raw != stable && now - changed >= 25) {
      stable = raw;
      if (stable) {
        pressedAt = now;
      } else {
        return {true, now - pressedAt};
      }
    }
    return {false, 0};
  }

  bool held(uint32_t now, uint32_t duration) const { return stable && raw && now - pressedAt >= duration; }

 private:
  bool raw = false, stable = false;
  uint32_t changed = 0, pressedAt = 0;
};

class Panel {
 public:
  Page page() const { return current; }

  Action update(uint32_t now, bool nextPressed, bool doPressed) {
    const auto next = nextButton.update(now, nextPressed);
    const auto action = doButton.update(now, doPressed);
    if (next.released && next.duration < 5000 && !doPressed) {
      const bool selectModule = current == Page::identify && next.duration < 750;
      if (selectModule) return Action::nextModule;
      current = Page((unsigned(current) + 1) % unsigned(Page::count));
      if (current == Page::identify) return Action::nextModule;
    }
    if (action.released) fired = false;
    if (current == Page::wifi || current == Page::reset) {
      if (!fired && doButton.held(now, current == Page::wifi ? 5000 : 10000)) {
        fired = true;
        return current == Page::wifi ? Action::setup : Action::reset;
      }
      return Action::none;
    }
    if (!action.released || action.duration >= 5000) return Action::none;
    switch (current) {
      case Page::status: return Action::clearError;
      case Page::power: return Action::stop;
      case Page::modules: return Action::scan;
      case Page::flaps: return Action::home;
      case Page::test: return Action::cycle;
      case Page::identify: return Action::identify;
      default: return Action::none;
    }
  }

 private:
  Page current = Page::status;
  Button nextButton, doButton;
  bool fired = false;
};

}  // namespace sfctl::carrier
