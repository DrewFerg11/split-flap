// Module firmware management on the controller: the images kept in LittleFS (/modules), and update, revert and
// erase runs over the bus. The console (fwupdate, fwrevert, fwerase), the web UI and Home Assistant all go
// through this. Runs execute on the console task; image listing and status are safe to read from any task.
#pragma once
#include <ArduinoJson.h>
#include <stddef.h>
#include <stdint.h>
#include "module_catalog.h"
#include "module_update.h"

namespace sfctl::modulefw {

constexpr char IMAGE_DIR[] = "/modules";
constexpr uint32_t MAX_IMAGE = 64 * 1024;          // application capacity limit, header excluded
constexpr uint32_t MAX_PACKAGE = MAX_IMAGE + sfbus::update::HEADER_BYTES;   // a whole .sfp file

enum class State : uint8_t { none, queued, updating, installed, failed, skipped, erased };

struct Image : catalog::ImageInfo {
  char name[catalog::MAX_NAME]{};
  uint32_t size = 0;
  time_t added = 0;   // file write time: when the controller downloaded or received it (0 if the clock wasn't set)
};

// ---- image store (any task) ------------------------------------------------------------------------------
void begin();                                      // creates /modules and reads the images it holds
size_t images(Image *out, size_t max);             // a copy of the list, sorted by name
bool newestFor(uint16_t chip, uint16_t revision, Image &out);
using Reader = int (*)(void *context, uint8_t *out, size_t size);   // like httpd_req_recv: bytes read, <= 0 fails
// Called after the whole image is read and its header and CRC pass, before it becomes visible: false refuses it.
using Accept = bool (*)(void *context);
// Stores an uploaded image under name, replacing one with the same name. Returns nullptr or the reason.
const char *upload(const char *name, size_t length, Reader read, void *context, Accept accept = nullptr);
const char *remove(const char *name);
void refresh();                                    // re-reads /modules after files change outside this API

// ---- runs (console task) ---------------------------------------------------------------------------------
// Queues a run of one image. path is a name in /modules or an absolute LittleFS path. address is one module,
// or ADDR_BCAST for every placed module the image fits. revert allows installing an older version.
const char *queue(const char *path, uint8_t address, bool revert);
// Queues one run per newest image that has out-of-date modules. Sets count to the modules it will update.
const char *queueOutdated(size_t &count);
// Advances the queue. busReady is false while the caller still has to re-enumerate. Returns true when a run
// finished and the updated modules restarted, so the caller must re-enumerate before the next run starts.
bool service(bool busReady);
bool busy();                                       // a run is queued or transferring
// Keep development builds: a release doesn't count as newer than a dev build (0.0.0-rc.N). Saved in NVS;
// on by default.
bool keepDevBuilds();
bool setKeepDevBuilds(bool keep);
bool transferring();                               // the bus is carrying an image: keep other traffic off
// Erases a module's application so it stays in its bootloader. Returns nullptr or the reason.
const char *erase(uint8_t address);

// ---- status (any task) -----------------------------------------------------------------------------------
State state(uint8_t address, const char *&reason);
const char *stateName(State state);
void status(JsonObject out);                       // queue, current image, out-of-date count

}  // namespace sfctl::modulefw
