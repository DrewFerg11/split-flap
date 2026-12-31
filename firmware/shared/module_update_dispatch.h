// Route update frames in a bootloader. The caller owns bus I/O and flash.
#pragma once

#include "module_update.h"

namespace sfbus::update {

// ---- reset window (bootloader v2) ------------------------------------------------------------------------
// A bootloader starts a valid application by itself, so an application that runs but can't be talked to (a bad
// release, a broken bus handler) would leave no way back in. So after every reset that the application didn't
// ask for, the bootloader first listens for HOLD_WINDOW_MS. A broadcast C_UPDATE_HOLD in that time keeps it in
// update mode, unplaced, where discovery finds it and a new image can be installed. The controller repeats the
// command every HOLD_PERIOD_MS while the modules are power-cycled, so several fall inside each window.
constexpr uint32_t HOLD_WINDOW_MS = 50;
constexpr uint32_t HOLD_PERIOD_MS = 10;

inline bool holdsBootloader(const Frame &frame) {
  return frame.cmd == C_UPDATE_HOLD && frame.addr == ADDR_BCAST && frame.len == 0;
}

// Listens for the reset window. read() gives the next bus byte or a negative value, clock() the time in ms.
// The module sends nothing meanwhile.
template <typename Read, typename Clock>
bool heldAtReset(Parser &parser, Read read, Clock clock) {
  const uint32_t start = clock();
  while (clock() - start < HOLD_WINDOW_MS) {
    const int byte = read();
    if (byte >= 0 && parser.feed(uint8_t(byte), clock()) && holdsBootloader(parser.frame())) return true;
  }
  return false;
}

// What the bootloader knows about the application slot. `floor` is the version a transfer may not go below
// without ALLOW_DOWNGRADE; it survives the slot being cleared for a new image. `shown` is what Ping reports:
// zero from the moment the slot stops holding a runnable application, so an interrupted update never passes
// for an installed one.
struct SlotVersions {
  uint32_t floor = 0, shown = 0;
  void booted(uint32_t version) { floor = shown = version; }
  void replacing() { shown = 0; }
  void erased() { floor = shown = 0; }
};

// Returns true when an addressed request produced a reply. Broadcast DATA
// and END are processed silently. ENTER and ERASE belong to the chip port.
template <size_t MaxChunks, typename Port>
bool dispatch(const Frame &request, uint8_t address, Receiver<MaxChunks> &receiver,
              Port &port, Frame &reply) {
  if (address == ADDR_NEW || address > ADDR_MAX) return false;
  const bool broadcast = request.addr == ADDR_BCAST;
  if (broadcast) {
    if (request.cmd != C_UPDATE_DATA && request.cmd != C_UPDATE_END) return false;
  } else if (request.addr != address) {
    return false;
  }

  QueryReply response{{0, Result::invalid}, 0, 0};
  switch (request.cmd) {
    case C_UPDATE_BEGIN: {
      BeginMsg begin{};
      if (request.len != sizeof begin) break;
      memcpy(&begin, request.data, sizeof begin);
      response.reply = {begin.transfer,
                        receiver.begin(begin, port.capacity(), port.chip(), port.revision(),
                                       port.installedVersion(),
                                       [&](const Image &image) { return port.prepare(image); })};
      break;
    }
    case C_UPDATE_DATA: {
      DataPrefix prefix{};
      if (request.len <= sizeof prefix || request.len > sizeof prefix + CHUNK_BYTES) break;
      memcpy(&prefix, request.data, sizeof prefix);
      response.reply = {prefix.transfer,
                        receiver.data(prefix, request.data + sizeof prefix, request.len - sizeof prefix,
                                      [&](uint32_t offset, const uint8_t *bytes, size_t length) {
                                        return port.store(offset, bytes, length);
                                      })};
      break;
    }
    case C_UPDATE_END:
    case C_UPDATE_QUERY:
    case C_UPDATE_COMMIT: {
      TransferMsg transfer{};
      if (request.len != sizeof transfer) break;
      memcpy(&transfer, request.data, sizeof transfer);
      if (request.cmd == C_UPDATE_COMMIT) {
        const auto result = receiver.commit(transfer.transfer,
            [&](uint32_t offset, uint8_t *bytes, size_t length) {
              return port.read(offset, bytes, length);
            },
            [&](const Image &image) { return port.publish(image); });
        response.reply = {transfer.transfer, result};
      } else {
        response = receiver.query(transfer.transfer);
      }
      break;
    }
    default:
      return false;
  }

  if (broadcast) return false;
  reply.addr = address;
  reply.cmd = request.cmd | REPLY;
  reply.len = request.cmd == C_UPDATE_QUERY ? sizeof response : sizeof response.reply;
  memcpy(reply.data, &response, reply.len);
  return true;
}

}  // namespace sfbus::update
