#pragma once

#include <algorithm>
#include <cstdint>

// Which controller board this is, and the module power switch of the boards that have one. No hardware access here:
// board_io.cpp reads the pins and board_services.cpp drives the switch. Board design: pcb/CONTROLLER-LINEUP.md §6.
namespace sfctl::carrier {

enum class Board : uint8_t { unknown, rail, mini, direct };

inline const char *boardName(Board board) {
  switch (board) {
    case Board::rail: return "controller-rail";
    case Board::mini: return "controller-mini";
    case Board::direct: return "controller-direct";
    default: return "unknown";
  }
}

// idMv: GPIO3 with its internal pull-down on. Open on rail, a divider on mini, a pull-up on direct. miniPin: GPIO11
// reads high against its pull-down, which only mini's pull-up does. Between the bands the board stays unknown.
inline bool inMiniBand(uint16_t idMv) { return idMv >= 1200 && idMv <= 1800; }

inline Board boardFromId(uint16_t idMv, bool miniPin) {
  if (idMv < 1000) return Board::rail;
  if (inMiniBand(idMv)) return miniPin ? Board::mini : Board::unknown;
  return idMv > 2200 ? Board::direct : Board::unknown;
}

enum class PowerFault : uint8_t {
  none, unknownBoard, monitor, inputLow, inputHigh, stuckOn, noStart, sagged, tripped, resets
};

inline const char *faultText(PowerFault fault) {
  switch (fault) {
    case PowerFault::none: return "";
    case PowerFault::unknownBoard: return "Controller board not recognised: module power stays off";
    case PowerFault::monitor: return "The controller board's power readings are missing or wrong";
    case PowerFault::inputLow: return "The 12 V supply is missing or too low";
    case PowerFault::inputHigh: return "The supply voltage is too high: use a 12 V adapter";
    case PowerFault::stuckOn: return "Module power doesn't switch off: unplug and check for a short across the power switch";
    case PowerFault::noStart: return "Module power didn't come up: check the module wiring for a short";
    case PowerFault::sagged: return "Module power dropped: check the module wiring and the adapter";
    case PowerFault::tripped: return "Over-current shutdown: check the module wiring for a short";
    default: return "The controller kept resetting while it switched module power on";
  }
}

enum class PowerCommand : uint8_t { none, on, off, cycle };

struct PowerInputs {
  bool monitorReady = true;   // direct: the INA226 holds the over-current limit
  bool inputValid = true;
  uint16_t inputMv = 0;       // 12 V supply
  uint16_t moduleMv = 0;      // switched module rail
  bool trip = false;          // direct: the hardware latch holds the switch off
};

// The module power switch of controller-mini and controller-direct. Off until the supply is good and the module rail
// has discharged (so the modules really reset), then on with a deadline. A failure switches off. Failures that may be
// tried again wait longer each time and give up after RETRIES; the rest stay off until a command, or until the 12 V
// has been unplugged for INPUT_GONE_MS. Call update() every few milliseconds.
class ModulePower {
 public:
  static constexpr uint16_t INPUT_OFF_MV = 9000, INPUT_ON_MV = 10500, INPUT_MAX_MV = 15000;
  // Sag sits below INPUT_OFF_MV: with the 12 V unplugged both fall together, and that isn't a wiring fault.
  static constexpr uint16_t RAIL_UP_MV = 9500, RAIL_SAG_MV = 8500, RAIL_DROP_MV = 2500, DISCHARGED_MV = 2000;
  static constexpr uint32_t START_MS = 1000, SETTLE_MS = 250, DISCHARGE_MS = 20000, TRIP_BLANK_MS = 20;
  static constexpr uint32_t STABLE_MS = 60000, INPUT_GONE_MS = 5000;
  static constexpr uint8_t RETRIES = 3;

  enum class State : uint8_t { waiting, starting, settling, on, retry, latched, off };

  // retryWiring: a rail that doesn't come up, or that sags, may be tried again. True for mini, whose eFuse protects
  // itself; false for direct, whose FET must not be switched into the same short over and over.
  explicit ModulePower(bool retryWiring) : retryWiring(retryWiring) {}

  void begin(uint32_t now) { offSince = now; }

  bool enabled() const { return state == State::starting || state == State::settling || state == State::on; }
  bool up() const { return state == State::on; }
  bool starting() const { return state == State::starting || state == State::settling; }
  bool latched() const { return state == State::latched; }
  bool switchedOff() const { return state == State::off; }
  PowerFault fault() const { return reason; }

  void command(PowerCommand request, uint32_t now) {
    if (request == PowerCommand::none) return;
    if (request == PowerCommand::on && (enabled() || state == State::waiting)) return;
    // A rail that wouldn't discharge gets the full wait again.
    if (enabled() || state == State::latched) offSince = now;
    failures = 0;
    reason = PowerFault::none;
    state = request == PowerCommand::off ? State::off : State::waiting;
  }

  void update(uint32_t now, const PowerInputs &in) {
    // An unreadable input is not a missing one: a monitor that stops answering must not clear a latch.
    const bool inputLow = in.inputValid && in.inputMv <= INPUT_OFF_MV;
    if (!inputLow) {
      inputGone = false;
    } else if (!inputGone) {
      inputGone = true;
      inputGoneSince = now;
    }
    if (enabled()) {
      watch(now, in, inputLow);
      return;
    }
    if (state == State::off) return;
    if (inputGone && now - inputGoneSince >= INPUT_GONE_MS) {
      if (state == State::latched) offSince = now;
      failures = 0;
      state = State::waiting;
    }
    if (state == State::latched) return;
    if (state == State::retry) {
      if (int32_t(now - retryAt) < 0) return;
      state = State::waiting;
    }
    if (!in.monitorReady || !in.inputValid) { reason = PowerFault::monitor; return; }
    if (in.inputMv < INPUT_ON_MV) { reason = PowerFault::inputLow; return; }
    if (in.inputMv > INPUT_MAX_MV) { reason = PowerFault::inputHigh; return; }
    if (reason == PowerFault::monitor || reason == PowerFault::inputLow || reason == PowerFault::inputHigh)
      reason = PowerFault::none;
    if (in.moduleMv >= DISCHARGED_MV) {
      if (now - offSince >= DISCHARGE_MS) latch(PowerFault::stuckOn);
      return;
    }
    state = State::starting;
    since = now;
    trips = sags = 0;
  }

  // Kept in RTC memory over a restart, so a crash can't undo a latch, and a short that browns the controller out can't
  // switch the modules on forever: an attempt counts from switching on until it has run for STABLE_MS.
  uint32_t memo() const {
    if (state == State::latched) return MEMO | uint32_t(reason) << 4 | LATCHED;
    if (state == State::off) return MEMO | SWITCHED_OFF;
    return MEMO | uint32_t(failures + (enabled() ? 1 : 0));
  }

  // poweredUp: the controller lost its supply. requested: a restart somebody asked for (settings, an update).
  void restore(uint32_t memo, bool poweredUp, bool requested) {
    if (poweredUp || (memo & 0xffffff00u) != MEMO) return;
    const uint8_t count = memo & 0x0f, code = (memo >> 4) & 0x0f;
    if (count == SWITCHED_OFF) {
      state = State::off;
    } else if (count == LATCHED) {
      if (code && code <= uint8_t(PowerFault::resets)) latch(PowerFault(code));
    } else if (!requested) {
      failures = count;
      if (failures > RETRIES) latch(PowerFault::resets);
    }
  }

 private:
  static constexpr uint32_t MEMO = 0x5f1ab500;
  static constexpr uint8_t LATCHED = 0x0f, SWITCHED_OFF = 0x0e;

  const bool retryWiring;
  State state = State::waiting;
  PowerFault reason = PowerFault::none;
  uint32_t offSince = 0, since = 0, retryAt = 0, inputGoneSince = 0;
  uint8_t failures = 0, trips = 0, sags = 0;
  bool inputGone = false;

  void latch(PowerFault why) {
    reason = why;
    state = State::latched;
  }

  void drop(uint32_t now, PowerFault why, bool retry) {
    constexpr uint32_t WAIT_MS[RETRIES] = {5000, 15000, 60000};
    offSince = now;
    if (!retry || failures >= RETRIES) {
      latch(why);
      return;
    }
    retryAt = now + WAIT_MS[failures++];
    reason = why;
    state = State::retry;
  }

  void watch(uint32_t now, const PowerInputs &in, bool inputLow) {
    // The trip signal reaches the pin through an RC filter: skip the first milliseconds, then want it twice.
    trips = in.trip && now - since >= TRIP_BLANK_MS ? trips + 1 : 0;
    if (trips >= 2) { drop(now, PowerFault::tripped, false); return; }
    // The supply was good a moment ago: one that collapses while the modules start is folding back into a short.
    if (inputLow && state == State::starting && !retryWiring) { drop(now, PowerFault::noStart, false); return; }
    if (inputLow) { drop(now, PowerFault::inputLow, true); return; }
    if (in.inputValid && in.inputMv > INPUT_MAX_MV) {
      offSince = now;
      reason = PowerFault::inputHigh;
      state = State::waiting;
      return;
    }
    if (!in.monitorReady) { drop(now, PowerFault::monitor, true); return; }

    if (state == State::starting) {
      if (in.moduleMv >= RAIL_UP_MV) {
        state = State::settling;
        since = now;
      } else if (now - since >= START_MS) {
        drop(now, PowerFault::noStart, retryWiring);
      }
      return;
    }
    const bool sag = in.moduleMv <= RAIL_SAG_MV || (in.inputValid && in.moduleMv + RAIL_DROP_MV < in.inputMv);
    sags = sag ? sags + 1 : 0;
    if (sags >= 2) { drop(now, PowerFault::sagged, retryWiring); return; }
    if (state == State::settling) {
      if (now - since < SETTLE_MS) return;
      state = State::on;
      since = now;
      reason = PowerFault::none;
    } else if (failures && now - since >= STABLE_MS) {
      failures = 0;
    }
  }
};

// controller-direct's current monitor: a shunt over-limit alert that switches the modules off in hardware and stays
// latched. The figures are whole-board (pcb/controller-direct/design/DESIGN-1.md §5.4, §5.5), for a 5 A adapter.
struct DirectMonitor {
  static constexpr uint32_t SHUNT_MICRO_OHMS = 2000, TRIP_MA = 4900;
  static constexpr uint16_t CONFIG = 0x4207;        // averaging 4, 140 us conversions, shunt and bus continuous
  static constexpr uint16_t CALIBRATION = 2048;     // 1.25 mA per count
  static constexpr uint16_t LIMIT = uint64_t(TRIP_MA) * SHUNT_MICRO_OHMS / 2500;   // 2.5 uV per count
  static constexpr uint16_t MASK = 0x8001;          // shunt over-limit, latched, active low

  static bool configMatches(uint16_t value) { return (value & 0x8fff) == (CONFIG & 0x8fff); }   // bits 14-12: reserved
  static bool maskMatches(uint16_t value) { return (value & ~0x001c) == MASK; }                 // bits 4-2: flags
};

inline constexpr uint16_t TRIP_MV = 1200;   // direct's TRIP_SENSE: ~0 V with the switch on, 2.2-2.7 V with it off

// MOD_SENSE and VIN_SENSE: 470 k over 47 k.
inline uint16_t dividerMv(int pinMv) { return pinMv <= 0 ? 0 : uint16_t(std::min(65535, pinMv * 517 / 47)); }

// mini's eFuse current monitor: 0.2 V per amp.
inline float imonAmps(int pinMv) { return pinMv <= 0 ? 0 : pinMv / 200.0f; }

}  // namespace sfctl::carrier
