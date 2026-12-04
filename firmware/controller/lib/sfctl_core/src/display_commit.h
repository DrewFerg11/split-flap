#pragma once
#include "display_model.h"
#include "sfbus.h"

namespace sfctl {

inline bool showsFlap(const sfbus::Status &status, const DisplayMove &move) {
  if (!(status.flags & sfbus::F_HOMED) || status.flapX100 < 0 || !move.flapCount) return false;
  return ((status.flapX100 + 50) / 100) % move.flapCount == move.flap;
}

enum class MoveError : uint8_t { none, noReply, settingsPending, notHomed, stoppedShort, timedOut, interrupted };

inline MoveError finishedMove(const sfbus::Status &status, const DisplayMove &move, bool acknowledged = true) {
  if (status.stop == sfbus::R_NOTHOMED || !(status.flags & sfbus::F_HOMED)) return MoveError::notHomed;
  if (!acknowledged && status.stop == sfbus::R_NONE) return MoveError::noReply;
  return status.stop == sfbus::R_DONE && showsFlap(status, move) ? MoveError::none : MoveError::stoppedShort;
}

}  // namespace sfctl
