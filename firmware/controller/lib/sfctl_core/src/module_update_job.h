// Advance one bus operation at a time for modules already in the bootloader.
#pragma once

#include <assert.h>

#include "module_update_sender.h"

namespace sfctl {

template <size_t MaxTargets>
class ModuleUpdateJob {
 public:
  enum class Outcome : uint8_t { pending, committed, rejected, transportError, sourceError };

  explicit ModuleUpdateJob(const sfbus::update::BeginMsg &image)
      : image(image), sender(image.transfer, image.size) {}

  bool add(uint8_t address) {
    if (started || count == MaxTargets || !address || address > sfbus::ADDR_MAX) return false;
    for (size_t i = 0; i < count; ++i)
      if (targets[i].address == address) return false;
    targets[count++].address = address;
    return true;
  }

  bool done() const { return phase == Phase::done; }
  void transportLost() {
    pending = false;
    failAll(Outcome::transportError);
  }
  size_t targetCount() const { return count; }
  Outcome outcome(size_t index) const {
    assert(index < count);
    return targets[index].outcome;
  }
  sfbus::update::Result result(size_t index) const {
    assert(index < count);
    return targets[index].result;
  }

  // The caller schedules the frame with the bus worker and paces DATA writes.
  // Call finish once per emitted request, after bus retries and any flash delay.
  template <typename Read>
  bool next(sfbus::Frame &frame, Read read) {
    using namespace sfbus;
    using namespace sfbus::update;
    if (pending || done()) return false;
    started = true;
    if (!count || !image.transfer || image.size < 8) {
      failAll(Outcome::sourceError);
      return false;
    }
    switch (phase) {
      case Phase::begin:
        makeFrame(frame, targets[index].address, C_UPDATE_BEGIN, image);
        break;
      case Phase::broadcast:
      case Phase::repair:
        if (!sender.next(frame, read)) {
          failAll(Outcome::sourceError);
          return false;
        }
        break;
      case Phase::end:
        makeFrame(frame, ADDR_BCAST, C_UPDATE_END, TransferMsg{image.transfer});
        break;
      case Phase::query:
      case Phase::commit:
        makeFrame(frame, targets[index].address,
                  phase == Phase::query ? C_UPDATE_QUERY : C_UPDATE_COMMIT,
                  TransferMsg{image.transfer});
        break;
      case Phase::done:
        return false;
    }
    address = frame.addr;
    command = frame.cmd;
    pending = true;
    return true;
  }

  void finish(bool sent, const sfbus::Frame &reply) {
    using namespace sfbus;
    using namespace sfbus::update;
    if (!pending) return;
    pending = false;
    if (address == ADDR_BCAST) {
      if (!sent) return failAll(Outcome::transportError);
      if (phase == Phase::end) {
        phase = Phase::query;
        nextAccepted();
      } else {
        sender.advance();
        if (sender.complete()) phase = Phase::end;
      }
      return;
    }

    ReplyMsg status{};
    const size_t expected = phase == Phase::query ? sizeof(QueryReply) : sizeof status;
    if (!sent || reply.addr != address || reply.cmd != (command | REPLY) || reply.len != expected)
      return finishTarget(Outcome::transportError);
    memcpy(&status, reply.data, sizeof status);
    if (status.transfer != image.transfer || uint8_t(status.result) > uint8_t(Result::flashError))
      return finishTarget(Outcome::transportError);
    targets[index].result = status.result;
    if (status.result != Result::ok) return finishTarget(Outcome::rejected);

    switch (phase) {
      case Phase::begin:
        targets[index].accepted = true;
        finishTarget(Outcome::pending);
        break;
      case Phase::query: {
        if (!sender.repair(address, reply)) return finishTarget(Outcome::transportError);
        const uint32_t gapStart = read32(reply.data + sizeof(ReplyMsg));
        if (sender.complete()) {
          phase = Phase::commit;
        } else if (repairAttempts && gapStart < previousGapStart) {
          finishTarget(Outcome::transportError);
        } else {
          if (gapStart != previousGapStart) repairAttempts = 0;
          previousGapStart = gapStart;
          if (++repairAttempts > 3) return finishTarget(Outcome::transportError);
          phase = Phase::repair;
        }
        break;
      }
      case Phase::repair:
        sender.advance();
        if (sender.complete()) phase = Phase::query;
        break;
      case Phase::commit:
        finishTarget(Outcome::committed);
        break;
      default:
        break;
    }
  }

 private:
  enum class Phase { begin, broadcast, end, query, repair, commit, done };
  struct Target {
    uint8_t address = 0;
    bool accepted = false;
    Outcome outcome = Outcome::pending;
    sfbus::update::Result result = sfbus::update::Result::ok;
  };

  template <typename Payload>
  static void makeFrame(sfbus::Frame &frame, uint8_t address, uint8_t command, const Payload &payload) {
    frame.addr = address;
    frame.cmd = command;
    frame.len = sizeof payload;
    memcpy(frame.data, &payload, sizeof payload);
  }

  void failAll(Outcome outcome) {
    for (size_t i = 0; i < count; ++i)
      if (targets[i].outcome == Outcome::pending) targets[i].outcome = outcome;
    phase = Phase::done;
  }

  void nextAccepted() {
    while (index < count && !targets[index].accepted) ++index;
    if (index == count) phase = Phase::done;
  }

  void finishTarget(Outcome outcome) {
    targets[index++].outcome = outcome;
    if (phase == Phase::begin) {
      if (index != count) return;
      index = 0;
      phase = Phase::broadcast;
      nextAccepted();
      index = 0;
      return;
    }
    repairAttempts = 0;
    previousGapStart = 0;
    phase = Phase::query;
    nextAccepted();
  }

  static_assert(MaxTargets > 0, "Update job needs target storage");
  sfbus::update::BeginMsg image;
  ModuleUpdateSender sender;
  Target targets[MaxTargets]{};
  size_t count = 0;
  size_t index = 0;
  Phase phase = Phase::begin;
  uint32_t previousGapStart = 0;
  unsigned repairAttempts = 0;
  uint8_t address = 0;
  uint8_t command = 0;
  bool started = false;
  bool pending = false;
};

}  // namespace sfctl
