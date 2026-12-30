#pragma once

#include <algorithm>
#include <cstdint>
#include <cstdlib>
#include "sfbus.h"

// Keeps the motors' estimated current within what the controller board's supply gives. No hardware access here:
// sfctl.cpp asks before it sends a command that starts a motor. Measurements: pcb/module-board/design/current-measurements.md.
namespace sfctl {

// mA from 12 V, for the larger (200 mm) drum. A 33 mm drum runs on about two thirds of it.
constexpr uint32_t MODULE_IDLE_MA = 15, MOTOR_RUN_MA = 115, MOTOR_START_MA = 440, MOTOR_LIMIT_MA = 1000;
constexpr uint32_t START_WINDOW_MS = 300;     // a start without a ramp draws its peak for less than this
constexpr int32_t RAMP_MIN_MS = 100;          // a shorter ramp counts as none
constexpr uint32_t LOAD_EXPIRES_MS = 30000;   // without any word from the module

inline bool startsMotor(uint8_t cmd) {
  using namespace sfbus;
  return cmd == C_HOME || cmd == C_FLAP || cmd == C_DRIVE || cmd == C_MOVE || cmd == C_REV || cmd == C_TEST ||
         cmd == C_IDENT;
}

// A module's settings that decide its current. Until they are known, assume the most.
struct DriveSettings {
  int32_t fast = 100, slow = 100, home = 100, ramp = 0, rest = 0;

  void set(uint8_t key, int32_t value) {
    using namespace sfbus;
    if (key == K_FAST) fast = value;
    if (key == K_SLOW) slow = value;
    if (key == K_HOME) home = value;
    if (key == K_RAMP) ramp = value;
    if (key == K_REST) rest = value;
  }
};

struct MotorLoad {
  uint16_t startMa = 0, runMa = 0;
};

inline uint32_t dutyOf(int32_t value) {
  return value < 0 ? std::min<uint32_t>(100, 0u - uint32_t(value)) : std::min<int32_t>(100, value);
}
inline uint32_t runMa(uint32_t duty) { return MOTOR_RUN_MA * duty / 100; }
// PWM scales both the motor current and the share of it the supply sees.
inline uint32_t startMa(uint32_t duty) { return MOTOR_START_MA * duty * duty / 10000; }

// turning: the motor may still be running, perhaps the other way, so a start without a ramp draws up to twice as much.
inline MotorLoad motorLoad(uint8_t cmd, int8_t drive, const DriveSettings &settings, bool turning) {
  using namespace sfbus;
  const bool ramped = settings.ramp >= RAMP_MIN_MS;
  uint32_t top = dutyOf(settings.fast), start = top;
  switch (cmd) {
    case C_DRIVE: start = top = dutyOf(drive); break;
    case C_TEST: start = top = 30; break;
    case C_IDENT: start = top = dutyOf(settings.slow); break;
    case C_HOME:
      // The module goes on to its rest flap by itself, with a second start at the fast duty.
      top = settings.rest >= 0 ? std::max(dutyOf(settings.home), dutyOf(settings.fast)) : dutyOf(settings.home);
      start = ramped ? std::min(dutyOf(settings.slow), top) : top;
      break;
    default: start = ramped ? std::min(dutyOf(settings.slow), top) : top; break;
  }
  const bool kick = cmd == C_DRIVE || cmd == C_TEST || !ramped;
  uint32_t peak = startMa(start);
  if (kick && turning) peak = std::min(MOTOR_LIMIT_MA, peak * 2);
  MotorLoad load;
  load.startMa = std::max(peak, runMa(top));
  // The self-test and an unramped home start the motor again before they end.
  load.runMa = cmd == C_TEST || (cmd == C_HOME && !ramped) ? load.startMa : runMa(top);
  return load;
}

template <uint8_t MaxAddr>
class StartLimit {
 public:
  // budgetMa: the whole board, its own boardMa and every module included. 0 = no limit.
  void configure(uint32_t budgetMa, uint32_t boardMa) { budget = budgetMa; board = boardMa; }
  bool enabled() const { return budget != 0; }

  bool settingsKnown(uint8_t addr) const { return entries[addr].known; }
  const DriveSettings &settings(uint8_t addr) const { return entries[addr].settings; }
  void setAll(uint8_t addr, const int32_t *values) {
    for (uint8_t key = 0; key < sfbus::K_COUNT; ++key) entries[addr].settings.set(key, values[key]);
    entries[addr].known = true;
  }
  void set(uint8_t addr, uint8_t key, int32_t value) { entries[addr].settings.set(key, value); }

  void started(uint8_t addr, const MotorLoad &load, uint32_t now) {
    auto &entry = entries[addr];
    entry.load = load;
    entry.active = true;
    entry.startedAt = entry.heardAt = now;
  }
  // From each status reply.
  void heard(uint8_t addr, bool idle, uint32_t now) {
    if (idle) entries[addr].active = false;
    else entries[addr].heardAt = now;
  }
  bool turning(uint8_t addr) const { return entries[addr].active; }
  void forget(uint8_t addr) { entries[addr] = {}; }

  // Never less than what the module draws now: it may refuse the command (a flap before homing, a self-test or
  // identify while moving) or miss it, and carry on.
  MotorLoad loadFor(uint8_t addr, uint8_t cmd, int8_t drive, uint32_t now) {
    const uint32_t current = drawn(addr, now);   // first: it lets go of a silent module
    const auto &entry = entries[addr];
    MotorLoad load = motorLoad(cmd, drive, entry.settings, entry.active);
    if (!entry.active) return load;
    load.startMa = std::max<uint32_t>(load.startMa, current);
    load.runMa = std::max(load.runMa, entry.load.runMa);
    return load;
  }

  // May this module start now? One motor may always run, whatever the budget.
  bool fits(uint8_t addr, const MotorLoad &load, uint32_t now, unsigned modules) {
    if (!enabled()) return true;
    uint32_t others = 0;
    for (unsigned a = 1; a <= MaxAddr; ++a) if (a != addr) others += drawn(a, now);
    return !others || board + modules * MODULE_IDLE_MA + others + load.startMa <= budget;
  }

  // Would a broadcast fit, with every module starting at once? totalStartMa: the sum of their loads.
  bool fitsAll(uint32_t totalStartMa, unsigned modules) const {
    return !enabled() || modules < 2 || board + modules * MODULE_IDLE_MA + totalStartMa <= budget;
  }

 private:
  struct Entry {
    DriveSettings settings;
    MotorLoad load;
    uint32_t startedAt = 0, heardAt = 0;
    bool known = false, active = false;
  };
  Entry entries[MaxAddr + 1];
  uint32_t budget = 0, board = 0;

  uint32_t drawn(uint8_t addr, uint32_t now) {
    auto &entry = entries[addr];
    if (entry.active && now - entry.heardAt >= LOAD_EXPIRES_MS) entry.active = false;
    if (!entry.active) return 0;
    return now - entry.startedAt < START_WINDOW_MS ? std::max(entry.load.startMa, entry.load.runMa) : entry.load.runMa;
  }
};

// Per controller board, whole board in mA; from the boards' design documents. No limit on controller-rail, whose supply
// feeds the module rows directly.
struct StartBudget {
  uint32_t budgetMa, boardMa;
};
constexpr StartBudget DIRECT_BUDGET{4000, 250};   // below the 4.9 A hardware shutdown, with room for one jammed module
constexpr StartBudget MINI_BUDGET{2500, 200};     // 3 A adapter and eFuse

}  // namespace sfctl
