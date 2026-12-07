// Route update frames in a bootloader. The caller owns bus I/O and flash.
#pragma once

#include "module_update.h"

namespace sfbus::update {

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
