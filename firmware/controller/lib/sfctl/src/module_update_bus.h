// UART-worker adapter for updates to modules already placed in bootloader mode.
#pragma once

#include "module_update_job.h"
#include "sfctl.h"

namespace sfctl {

class ModuleUpdateBus {
 public:
  using Read = bool (*)(void *context, uint32_t offset, uint8_t *bytes, size_t length);
  using Complete = void (*)(void *context, const ModuleUpdateJob<MAX_ADDR> &job);

  explicit ModuleUpdateBus(const sfbus::update::BeginMsg &image) : job(image) {}
  bool add(uint8_t address) { return !read && address <= MAX_ADDR && job.add(address); }

  // Use a fresh instance for each transfer. Once queued, it cannot be cancelled
  // by the caller. Keep this object at the same address and keep the callback
  // context alive until completion. Both callbacks run on the UART worker. Read returns bytes
  // from the image payload. Callbacks must not make blocking bus requests.
  // The runtime pauses display operations before calling this.
  bool post(Read read, Complete complete, void *context, uint32_t powerGeneration);

 private:
  static void run(void *context, bool allowed);

  ModuleUpdateJob<MAX_ADDR> job;
  Read read = nullptr;
  Complete complete = nullptr;
  void *context = nullptr;
  uint32_t generation = 0;
};

}  // namespace sfctl
