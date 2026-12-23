// Keeps a USB port that nobody reads from holding up the console.
//
// With a PC attached but no program reading, the port's buffer fills and every further write waits out the
// driver's timeouts. After one write has timed out, this gate drops output for that port until the PC reads
// again, so the wait happens once instead of on every line.
#pragma once
#include <stddef.h>
#include <stdint.h>
#include <atomic>

namespace sfctl {

class WriteGate {
 public:
  static constexpr uint32_t RETRY_MS = 10000;   // try again this often anyway, in case the driver lost its wakeup

  // Whether to write `size` bytes now. connected: a PC is attached (without one the driver never waits).
  // room: free bytes in the port's buffer.
  bool open(size_t size, bool connected, int room, uint32_t now) const {
    return !stalled || !connected || (room > 0 && size <= static_cast<size_t>(room)) || room > roomAtStall ||
           now - stalledAt >= RETRY_MS;
  }

  // After a write: `whole` is whether the port took all of it.
  void wrote(bool whole, int room, uint32_t now) {
    if (!whole) {
      roomAtStall = room;
      stalledAt = now;
    }
    stalled = !whole;
  }

  bool isStalled() const { return stalled; }

 private:
  // Several tasks print. A race costs one extra wait or one dropped line, so no lock is needed.
  std::atomic<bool> stalled{false};
  std::atomic<int> roomAtStall{0};
  std::atomic<uint32_t> stalledAt{0};
};

}  // namespace sfctl
