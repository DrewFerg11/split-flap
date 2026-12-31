#pragma once

#include <stdint.h>

namespace sfctl {

class NetworkPolicy {
 public:
  static constexpr uint32_t JOIN_TIMEOUT_MS = 10000;
  static constexpr uint32_t PORTAL_IDLE_MS = 10 * 60 * 1000;

  void reset(uint32_t now) { retryAt = now; backoff = 1000; }
  bool retryDue(uint32_t now) const { return int32_t(now - retryAt) >= 0; }
  void failed(uint32_t now) {
    retryAt = now + backoff;
    if (backoff < 16000) backoff *= 2;
  }

  // The setup hotspot has no password, and whoever joins it can move the controller to another network.
  // So it opens by itself only while there is no saved network to protect. With one saved it opens when
  // asked for (the SETUP or BOOT button, the panel), and a lost network is retried for as long as it takes.
  static bool portalWanted(bool requested, bool savedNetwork) { return requested || !savedNetwork; }

  // A hotspot opened by hand beside a saved network closes once nobody has used its page for this long,
  // and the controller goes back to that network.
  static bool portalIdle(uint32_t now, uint32_t lastUsed, bool savedNetwork) {
    return savedNetwork && now - lastUsed >= PORTAL_IDLE_MS;
  }

 private:
  uint32_t retryAt = 0, backoff = 1000;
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
