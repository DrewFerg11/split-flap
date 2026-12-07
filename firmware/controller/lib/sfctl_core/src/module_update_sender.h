// Controller-side chunk generation. The update job owns bus scheduling and retries.
#pragma once

#include "module_update.h"

namespace sfctl {

class ModuleUpdateSender {
 public:
  ModuleUpdateSender(uint32_t transfer, uint32_t imageSize)
      : transfer(transfer), imageSize(imageSize), end(imageSize) {}

  // Select the range requested by a particular module. Invalid replies leave
  // the current range untouched. A successful zero-length range needs no repair.
  bool repair(uint8_t module, const sfbus::Frame &frame) {
    using namespace sfbus;
    using namespace sfbus::update;
    if (!transfer || !module || module > ADDR_MAX || frame.addr != module ||
        frame.cmd != (C_UPDATE_QUERY | REPLY) || frame.len != sizeof(QueryReply)) return false;

    QueryReply response{};
    memcpy(&response, frame.data, sizeof response);
    if (response.reply.transfer != transfer || response.reply.result != Result::ok ||
        response.offset > imageSize || response.size > imageSize - response.offset) return false;

    const uint32_t limit = response.offset + response.size;
    if (!response.size) {
      if (response.offset != imageSize) return false;
    } else if (response.offset % CHUNK_BYTES || (limit != imageSize && limit % CHUNK_BYTES)) {
      return false;
    }

    address = module;
    offset = response.offset;
    end = limit;
    return true;
  }

  bool complete() const { return offset == end; }

  // Read from the image payload, excluding the file header. Leave the cursor
  // unchanged until the caller confirms that this frame was sent successfully.
  template <typename Read>
  bool next(sfbus::Frame &frame, Read read) const {
    using namespace sfbus;
    using namespace sfbus::update;
    if (!transfer || complete()) return false;
    const auto length = chunkLength();
    if (!read(offset, frame.data + sizeof(DataPrefix), length)) return false;
    const DataPrefix prefix{transfer, offset};
    memcpy(frame.data, &prefix, sizeof prefix);
    frame.addr = address;
    frame.cmd = C_UPDATE_DATA;
    frame.len = sizeof prefix + length;
    return true;
  }

  // Advance the current range after confirming a send. Do not call repair()
  // between building the frame with next() and advancing its cursor.
  void advance() { offset += chunkLength(); }

 private:
  size_t chunkLength() const {
    const uint32_t remaining = end - offset;
    return remaining < sfbus::update::CHUNK_BYTES ? remaining : sfbus::update::CHUNK_BYTES;
  }

  uint32_t transfer;
  uint32_t imageSize;
  uint32_t offset = 0;
  uint32_t end;
  uint8_t address = sfbus::ADDR_BCAST;
};

}  // namespace sfctl
