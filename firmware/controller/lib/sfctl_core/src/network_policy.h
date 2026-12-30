#pragma once

#include <stdint.h>

namespace sfctl {

class NetworkPolicy {
 public:
  static constexpr uint32_t PORTAL_DELAY_MS = 60000;
  static constexpr uint32_t JOIN_TIMEOUT_MS = 10000;

  void reset(uint32_t now) { offlineSince = retryAt = now; backoff = 1000; }
  bool portalDue(uint32_t now) const { return now - offlineSince >= PORTAL_DELAY_MS; }
  bool retryDue(uint32_t now) const { return int32_t(now - retryAt) >= 0; }
  void failed(uint32_t now) {
    retryAt = now + backoff;
    if (backoff < 16000) backoff *= 2;
  }

 private:
  uint32_t offlineSince = 0, retryAt = 0, backoff = 1000;
};

class SetupHold {
 public:
  explicit SetupHold(bool heldAtBoot, bool resetEnabled = true, uint32_t holdMs = 10000)
      : resetEnabled(resetEnabled), holdMs(holdMs), waitRelease(heldAtBoot) {}

  bool update(uint32_t now, bool held) {
    if (!resetEnabled) return false;
    if (!held) { waitRelease = timing = false; return false; }
    if (waitRelease) return false;
    if (!timing) { since = now; timing = true; }
    if (now - since < holdMs) return false;
    waitRelease = true;
    return true;
  }

 private:
  const bool resetEnabled;
  const uint32_t holdMs;
  bool waitRelease = false, timing = false;
  uint32_t since = 0;
};

enum class NetworkState : uint8_t { offline, connecting, setup, online };

inline bool statusLight(NetworkState state, bool busUp, uint32_t now) {
  if (state == NetworkState::setup) return now % 1000 < 500;
  if (state == NetworkState::connecting) return now % 250 < 125;
  if (!busUp) {
    const auto phase = now % 2000;
    return phase < 100 || (phase >= 200 && phase < 300);
  }
  return state == NetworkState::online && now % 2000 < 75;
}

}  // namespace sfctl
