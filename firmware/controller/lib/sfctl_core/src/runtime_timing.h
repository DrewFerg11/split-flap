#pragma once
#include <stdint.h>
#include "sfbus.h"

namespace sfctl {

constexpr uint32_t MOTION_POLL_MS = 60;
constexpr uint32_t HEALTH_POLL_MS = 5000;

template <uint8_t MaxAddr>
class StatusSchedule {
 public:
  void defer(uint8_t addr, uint32_t now) { lastPoll[addr] = now; }

  template <class Registry>
  uint8_t next(uint32_t now, const Registry &modules) {
    uint8_t addr = cursor;
    for (unsigned i = 0; i < MaxAddr; i++) {
      const auto &module = modules[addr];
      const uint32_t interval = module.moving ? MOTION_POLL_MS : HEALTH_POLL_MS;
      const uint8_t nextAddr = addr < MaxAddr ? addr + 1 : 1;
      if (module.known && now - lastPoll[addr] >= interval) {
        lastPoll[addr] = now;
        cursor = nextAddr;
        return addr;
      }
      addr = nextAddr;
    }
    return 0;
  }

 private:
  uint32_t lastPoll[MaxAddr + 1]{};
  uint8_t cursor = 1;
};

class DiscoveryRounds {
 public:
  void observe(bool heard, bool placed) {
    if (placed) {
      quietRounds = stalledRounds = 0;
    } else if (heard) {
      quietRounds = 0;
      stalledRounds++;
    } else {
      quietRounds++;
    }
  }

  bool quiet() const { return quietRounds >= 2; }
  bool retry() const { return !quiet() && stalledRounds < 24; }

 private:
  uint8_t quietRounds = 0, stalledRounds = 0;
};

class HomeWait {
 public:
  enum Result { WAITING, POLL, EXPIRED, HOMED, FAILED };

  void start(uint32_t now) { started = lastPoll = now; }

  Result next(uint32_t now) {
    if (now - started >= 60000) return EXPIRED;
    if (now - lastPoll < MOTION_POLL_MS) return WAITING;
    lastPoll = now;
    return POLL;
  }

  static Result reply(bool received, const sfbus::Status &status) {
    if (!received || status.mode != sfbus::M_IDLE) return WAITING;
    return status.stop == sfbus::R_HOMED ? HOMED : FAILED;
  }

 private:
  uint32_t started = 0, lastPoll = 0;
};

}  // namespace sfctl
