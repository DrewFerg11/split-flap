#include "module_fw.h"
#include "console_io.h"

#include <Arduino.h>
#include <LittleFS.h>
#include <Preferences.h>
#include <esp_random.h>
#include <freertos/FreeRTOS.h>
#include <freertos/task.h>
#include <algorithm>
#include <atomic>
#include <deque>
#include <memory>
#include <mutex>
#include <vector>

#include "module_update_bus.h"
#include "module_update_dispatch.h"
#include "module_update_store.h"
#include "sfctl.h"
#include "web.h"

namespace sfctl::modulefw {
namespace {

using namespace sfbus;
using namespace sfbus::update;
using UpdateJob = ModuleUpdateJob<MAX_ADDR>;

constexpr char UPLOAD_TEMP[] = "/modules/.upload.tmp";
constexpr size_t MAX_IMAGES = 16;
constexpr size_t MAX_RUNS = 8;

// ---- image store ------------------------------------------------------------------------------------------

std::mutex storeLock;
std::vector<Image> held;
// Web uploads and the catalog download share the staging file: one at a time, and no delete in between.
std::mutex uploadLock;

void scan() {
  std::vector<Image> found;
  File dir = LittleFS.open(IMAGE_DIR);
  if (dir && dir.isDirectory()) {
    for (File entry = dir.openNextFile(); entry && found.size() < MAX_IMAGES; entry = dir.openNextFile()) {
      if (entry.isDirectory()) continue;
      const char *name = entry.name();
      const char *slash = strrchr(name, '/');
      if (slash) name = slash + 1;
      if (!catalog::validImageName(name)) continue;
      Image image{};
      strlcpy(image.name, name, sizeof image.name);
      entry.close();
      fs::File file;
      sfbus::update::Image header{};
      const String path = String(IMAGE_DIR) + "/" + image.name;
      if (openModuleImage(path.c_str(), MAX_IMAGE, file, header) != Validation::ok) continue;
      image.size = file.size();
      image.added = file.getLastWrite();
      image.version = header.version;
      image.chip = header.chip;
      image.revision = header.revision;
      found.push_back(image);
    }
  }
  std::sort(found.begin(), found.end(), [](const Image &a, const Image &b) { return strcmp(a.name, b.name) < 0; });
  {
    std::lock_guard<std::mutex> lock(storeLock);
    held.swap(found);
  }
  web::notifyModules();
}

String pathFor(const char *pathOrName) {
  return pathOrName[0] == '/' ? String(pathOrName) : String(IMAGE_DIR) + "/" + pathOrName;
}

// ---- runs ---------------------------------------------------------------------------------------------------

struct Run {
  String path;
  uint8_t address = ADDR_BCAST;
  bool revert = false;
  bool onlyOutdated = false;
};

struct Transfer {
  fs::File image;
  std::unique_ptr<ModuleUpdateBus> bus;
  uint8_t addresses[MAX_ADDR]{};
  UpdateJob::Outcome outcomes[MAX_ADDR]{};
  Result results[MAX_ADDR]{};
  size_t count = 0;
  std::atomic<bool> complete{false};
};

std::deque<Run> runs;                       // console task only
std::unique_ptr<Transfer> active;           // console task only
std::atomic<bool> busyFlag{false}, transferFlag{false};

std::mutex statusLock;
struct Entry {
  State state = State::none;
  const char *reason = "";
};
Entry entries[MAX_ADDR + 1];
String currentImage;
size_t queuedRuns = 0;

void setState(uint8_t address, State state, const char *reason = "") {
  if (!address || address > MAX_ADDR) return;
  {
    std::lock_guard<std::mutex> lock(statusLock);
    entries[address] = {state, reason};
  }
  web::notifyModules();
}

void syncFlags() {
  busyFlag.store(!runs.empty() || active);
  transferFlag.store(bool(active));
  std::lock_guard<std::mutex> lock(statusLock);
  queuedRuns = runs.size();
}

const char *outcomeName(UpdateJob::Outcome outcome) {
  switch (outcome) {
    case UpdateJob::Outcome::pending: return "pending";
    case UpdateJob::Outcome::committed: return "installed";
    case UpdateJob::Outcome::rejected: return "rejected by the module";
    case UpdateJob::Outcome::transportError: return "failed: no reply";
    case UpdateJob::Outcome::sourceError: return "failed: image read error";
  }
  return "?";
}

const char *resultName(Result result) {
  switch (result) {
    case Result::ok: return "ok";
    case Result::invalid: return "invalid request";
    case Result::incompatible: return "incompatible image";
    case Result::tooLarge: return "image too large";
    case Result::downgrade: return "downgrade refused";
    case Result::badCrc: return "CRC mismatch";
    case Result::noTransfer: return "no transfer";
    case Result::missingData: return "missing data";
    case Result::flashError: return "flash error";
  }
  return "?";
}

bool updateCommand(uint8_t address, uint8_t command) {
  Frame reply{};
  return request(address, command, reply, nullptr, 0, 1) && reply.len == sizeof(ReplyMsg) &&
         read32(reply.data) == 0 && reply.data[4] == uint8_t(Result::ok);
}

// Puts a module's application into its bootloader. The application resets as it replies, so a lost reply
// leaves the module in its bootloader with nothing to show for it. The bootloader answers the same command, so
// ask once more after the restart instead of reporting a module that is in fact ready.
bool enterBootloader(uint8_t address) {
  if (updateCommand(address, C_UPDATE_ENTER)) return true;
  vTaskDelay(pdMS_TO_TICKS(150) + 1);
  return updateCommand(address, C_UPDATE_ENTER);
}

// How long a module takes to answer as its application again after its bootloader restarts it: the reset
// window, the CRC of a full application slot on the slower chip (about 230 ms), and start-up.
constexpr uint32_t RESTART_MS = HOLD_WINDOW_MS + 350;

const char *skipReason(const sfbus::update::Image &image, const Ping &ping, bool revert) {
  if (!ping.bootloaderVersion) return "no bootloader";
  switch (validateTarget(image, MAX_IMAGE, ping.chip, ping.revision, ping.applicationVersion, revert)) {
    case Validation::ok:
      return revert && image.version >= ping.applicationVersion ? "image is not older, use fwupdate" : nullptr;
    case Validation::downgrade: return "image is older than the installed one, use fwrevert";
    case Validation::incompatible: return "image is for another chip or board revision";
    case Validation::tooLarge: return "image too large";
    default: return "image invalid";
  }
}

// Probes the run's modules, puts the accepted ones in their bootloader and hands the transfer to the bus.
void startRun(const Run &run) {
  auto transfer = std::make_unique<Transfer>();
  sfbus::update::Image image{};
  const String path = pathFor(run.path.c_str());
  const char *name = strrchr(path.c_str(), '/') + 1;
  if (openModuleImage(path.c_str(), MAX_IMAGE, transfer->image, image) != Validation::ok) {
    Console.printf("Module image %s is missing or invalid\n", path.c_str());
    return;
  }
  const uint32_t generation = busPowerGeneration();
  uint32_t id = esp_random();
  if (!id) id = 1;
  transfer->bus = std::make_unique<ModuleUpdateBus>(
      BeginMsg{id, image.size, image.crc, image.version, image.chip, image.revision,
               uint8_t(run.revert ? ALLOW_DOWNGRADE : 0)});
  Frame stopReply{};
  if (!request(ADDR_BCAST, C_STOP, stopReply)) {
    Console.println("Module bus unavailable");
    return;
  }
  uint8_t skipped[MAX_ADDR]{};
  size_t skippedCount = 0;
  for (unsigned candidate = 1; candidate <= MAX_ADDR; ++candidate) {
    if (run.address == ADDR_BCAST ? !known(candidate) : candidate != run.address) continue;
    if (!busPowered() || busPowerGeneration() != generation) break;
    Ping info{};
    const bool answered = sfctl::ping(candidate, info, 2);
    // An "update outdated" run takes only this image's chip and revision, and only modules older than it.
    if (run.onlyOutdated && answered &&
        (!info.bootloaderVersion || info.chip != image.chip || info.revision != image.revision ||
         image.version <= info.applicationVersion)) continue;
    const char *reason = answered ? skipReason(image, info, run.revert) : "no reply";
    if (!reason && !enterBootloader(candidate)) reason = "did not enter the bootloader";
    if (reason) {
      Console.printf("[%u] %s, skipped\n", candidate, reason);
      setState(candidate, State::skipped, reason);
      skipped[skippedCount++] = candidate;
      continue;
    }
    if (transfer->bus->add(candidate)) {
      transfer->addresses[transfer->count++] = candidate;
      setState(candidate, State::updating);
    }
  }
  const auto printSkipped = [&] {
    if (!skippedCount) return;
    Console.print("Skipped:");
    for (size_t i = 0; i < skippedCount; ++i) Console.printf(" %u", skipped[i]);
    Console.println();
  };
  if (!transfer->count) {
    Console.printf("No modules accepted %s\n", name);
    printSkipped();
    return;
  }
  // Allow the last application to reset and start the bootloader before BEGIN.
  vTaskDelay(pdMS_TO_TICKS(150) + 1);
  const auto read = [](void *arg, uint32_t offset, uint8_t *bytes, size_t length) {
    return readModulePayload(&static_cast<Transfer *>(arg)->image, offset, bytes, length);
  };
  const auto finish = [](void *arg, const UpdateJob &job) {
    auto &transfer = *static_cast<Transfer *>(arg);
    for (size_t i = 0; i < job.targetCount(); ++i) {
      transfer.outcomes[i] = job.outcome(i);
      transfer.results[i] = job.result(i);
    }
    transfer.complete.store(true, std::memory_order_release);
  };
  if (!transfer->bus->post(read, finish, transfer.get(), generation)) {
    Console.print("Could not queue module update. These modules are now in their bootloader:");
    for (size_t i = 0; i < transfer->count; ++i) {
      Console.printf(" %u", transfer->addresses[i]);
      setState(transfer->addresses[i], State::failed, "could not start the transfer");
      updateCommand(transfer->addresses[i], C_UPDATE_EXIT);   // nothing was erased: back to the application (bootloader v2)
    }
    Console.println(". Run the update again to install the image.");
    printSkipped();
    return;
  }
  Console.printf("Updating %u module(s) with %s\n", unsigned(transfer->count), name);
  printSkipped();
  {
    std::lock_guard<std::mutex> lock(statusLock);
    currentImage = name;
  }
  active = std::move(transfer);
}

void finishRun() {
  for (size_t i = 0; i < active->count; ++i) {
    const auto outcome = active->outcomes[i];
    const auto address = active->addresses[i];
    // The module's result is only meaningful when it answered (installed or rejected).
    if (outcome == UpdateJob::Outcome::committed || outcome == UpdateJob::Outcome::rejected)
      Console.printf("[%u] update %s (module result: %s)\n", address, outcomeName(outcome),
                    resultName(active->results[i]));
    else
      Console.printf("[%u] update %s\n", address, outcomeName(outcome));
    if (outcome == UpdateJob::Outcome::committed) setState(address, State::installed);
    else setState(address, State::failed,
                  outcome == UpdateJob::Outcome::rejected ? resultName(active->results[i]) : outcomeName(outcome));
    // A module that didn't take the image is still in its bootloader. If its slot was never touched (the
    // image was refused before the erase, or the bus dropped) a v2 bootloader restarts its application on
    // this; with no application it refuses and stays, and a v1 bootloader doesn't answer. Either way the
    // module is no worse off, and one that can run again isn't left silent until the next power cycle.
    if (outcome != UpdateJob::Outcome::committed && updateCommand(address, C_UPDATE_EXIT))
      Console.printf("[%u] restarted with the application it had\n", address);
  }
  // The caller places the modules again next. Give the ones that just restarted time to be listening.
  vTaskDelay(pdMS_TO_TICKS(RESTART_MS));
  active.reset();
  std::lock_guard<std::mutex> lock(statusLock);
  currentImage = "";
}

void clearStates() {
  std::lock_guard<std::mutex> lock(statusLock);
  for (auto &entry : entries) entry = {};
}

}  // namespace

// ---- image store ----------------------------------------------------------------------------------------

std::atomic<bool> keepDev{true};

bool keepDevBuilds() { return keepDev.load(); }

bool setKeepDevBuilds(bool keep) {
  Preferences settings;
  if (!settings.begin("sfmodfw") || settings.putBool("keepdev", keep) != 1) return false;
  keepDev.store(keep);
  return true;
}

void begin() {
  {
    Preferences settings;
    if (settings.begin("sfmodfw", true)) keepDev.store(settings.getBool("keepdev", true));
  }
  if (!LittleFS.exists(IMAGE_DIR)) LittleFS.mkdir(IMAGE_DIR);
  LittleFS.remove(UPLOAD_TEMP);
  scan();
}

void refresh() { scan(); }

size_t images(Image *out, size_t max) {
  std::lock_guard<std::mutex> lock(storeLock);
  const size_t count = std::min(max, held.size());
  std::copy(held.begin(), held.begin() + count, out);
  return count;
}

bool newestFor(uint16_t chip, uint16_t revision, Image &out) {
  std::lock_guard<std::mutex> lock(storeLock);
  const int index = catalog::newest(held, held.size(), chip, revision);
  if (index < 0) return false;
  out = held[index];
  return true;
}

const char *upload(const char *name, size_t length, Reader read, void *context, Accept accept) {
  if (!catalog::validImageName(name)) return "Use a name of letters, digits, - _ . ending in .sfp";
  if (length <= HEADER_BYTES || length > MAX_PACKAGE) return "Image size is out of range";
  if (busyFlag.load()) return "A module update is running";
  std::unique_lock<std::mutex> staging(uploadLock, std::try_to_lock);
  if (!staging.owns_lock()) return "Another image is being stored; try again shortly";
  {
    std::lock_guard<std::mutex> lock(storeLock);
    bool replacing = false;
    for (const auto &image : held) replacing = replacing || !strcmp(image.name, name);
    if (!replacing && held.size() >= MAX_IMAGES) return "Image store is full: delete an image first";
  }
  File file = LittleFS.open(UPLOAD_TEMP, "w");
  if (!file) return "Could not open a temporary file";
  uint8_t buffer[512];
  size_t remaining = length;
  while (remaining) {
    const int count = read(context, buffer, std::min(sizeof buffer, remaining));
    if (count <= 0 || file.write(buffer, count) != size_t(count)) {
      file.close();
      LittleFS.remove(UPLOAD_TEMP);
      return "Upload interrupted or file system full";
    }
    remaining -= count;
  }
  file.close();
  fs::File check;
  sfbus::update::Image header{};
  const auto validation = openModuleImage(UPLOAD_TEMP, MAX_IMAGE, check, header);
  check.close();
  if (validation != Validation::ok) {
    LittleFS.remove(UPLOAD_TEMP);
    return validation == Validation::badCrc ? "Image CRC does not match its header" : "Not a valid module image";
  }
  if (accept && !accept(context)) {
    LittleFS.remove(UPLOAD_TEMP);
    return "Module image checksum did not match the catalog";
  }
  const String path = String(IMAGE_DIR) + "/" + name;
  LittleFS.remove(path);
  if (!LittleFS.rename(UPLOAD_TEMP, path)) {
    LittleFS.remove(UPLOAD_TEMP);
    return "Could not store the image";
  }
  scan();
  return nullptr;
}

const char *remove(const char *name) {
  if (!catalog::validImageName(name)) return "Unknown image";
  if (busyFlag.load()) return "A module update is running";
  std::lock_guard<std::mutex> staging(uploadLock);
  const String path = String(IMAGE_DIR) + "/" + name;
  if (!LittleFS.exists(path)) return "Unknown image";
  if (!LittleFS.remove(path)) return "Could not delete the image";
  scan();
  return nullptr;
}

// ---- runs -------------------------------------------------------------------------------------------------

const char *queue(const char *path, uint8_t address, bool revert) {
  if (!path || !*path) return "Specify an image";
  if (path[0] != '/' && !catalog::validImageName(path)) return "Unknown image";
  if (runs.size() >= MAX_RUNS) return "Too many updates queued";
  fs::File file;
  sfbus::update::Image image{};
  if (openModuleImage(pathFor(path).c_str(), MAX_IMAGE, file, image) != Validation::ok) return "Image is missing or invalid";
  if (!busy()) clearStates();
  if (address != ADDR_BCAST) setState(address, State::queued);
  runs.push_back({String(path), address, revert, false});
  syncFlags();
  return nullptr;
}

const char *queueOutdated(size_t &count) {
  count = 0;
  struct Plan { Image image; size_t modules; };
  std::vector<Plan> plans;
  for (unsigned a = 1; a <= MAX_ADDR; ++a) {
    const auto *entry = module(a);
    if (!entry->known || !entry->hasUid || !entry->ping.bootloaderVersion) continue;
    Image newest{};
    if (!newestFor(entry->ping.chip, entry->ping.revision, newest)) continue;
    if (!catalog::outdated(entry->ping.bootloaderVersion, entry->ping.applicationVersion, &newest, keepDev.load())) continue;
    auto plan = std::find_if(plans.begin(), plans.end(), [&](const Plan &p) { return !strcmp(p.image.name, newest.name); });
    if (plan == plans.end()) plans.push_back({newest, 1});
    else plan->modules++;
    ++count;
  }
  if (!count) return nullptr;
  if (runs.size() + plans.size() > MAX_RUNS) return "Too many updates queued";
  if (!busy()) clearStates();
  for (unsigned a = 1; a <= MAX_ADDR; ++a) {
    const auto *entry = module(a);
    Image newest{};
    if (entry->known && entry->hasUid && entry->ping.bootloaderVersion &&
        newestFor(entry->ping.chip, entry->ping.revision, newest) &&
        catalog::outdated(entry->ping.bootloaderVersion, entry->ping.applicationVersion, &newest, keepDev.load()))
      setState(a, State::queued);
  }
  for (const auto &plan : plans) runs.push_back({String(plan.image.name), ADDR_BCAST, false, true});
  syncFlags();
  return nullptr;
}

bool service(bool busReady) {
  bool finished = false;
  if (active) {
    if (!active->complete.load(std::memory_order_acquire)) return false;
    finishRun();
    finished = true;
  } else if (busReady && !runs.empty()) {
    const Run run = runs.front();
    runs.pop_front();
    startRun(run);
  }
  syncFlags();
  return finished;
}

bool busy() { return busyFlag.load(); }
bool transferring() { return transferFlag.load(); }

const char *erase(uint8_t address) {
  if (!address || address > MAX_ADDR) return "Unknown module";
  if (busy()) return "A module update is running";
  Ping ping{};
  if (!sfctl::ping(address, ping, 2)) return "No module reply";
  if (!ping.bootloaderVersion) return "This module has no bootloader";
  if (!enterBootloader(address)) return "Module did not enter the bootloader";
  vTaskDelay(pdMS_TO_TICKS(150) + 1);
  if (!updateCommand(address, C_UPDATE_ERASE)) return "Erase not acknowledged";
  Ping refreshed{};
  sfctl::ping(address, refreshed, 2);          // the bootloader answers: the registry now shows no application
  setState(address, State::erased);
  return nullptr;
}

// ---- status -----------------------------------------------------------------------------------------------

State state(uint8_t address, const char *&reason) {
  std::lock_guard<std::mutex> lock(statusLock);
  if (!address || address > MAX_ADDR) { reason = ""; return State::none; }
  reason = entries[address].reason;
  return entries[address].state;
}

const char *stateName(State value) {
  switch (value) {
    case State::queued: return "queued";
    case State::updating: return "updating";
    case State::installed: return "installed";
    case State::failed: return "failed";
    case State::skipped: return "skipped";
    case State::erased: return "erased";
    default: return "";
  }
}

void status(JsonObject out) {
  std::lock_guard<std::mutex> lock(statusLock);
  out["busy"] = busyFlag.load();
  out["transferring"] = transferFlag.load();
  if (currentImage.length()) out["image"] = currentImage;
  out["queued"] = queuedRuns;
}

}  // namespace sfctl::modulefw
