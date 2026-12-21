#include "ota.h"

#include <Arduino.h>
#include <Preferences.h>
#include <esp_app_desc.h>
#include <esp_crt_bundle.h>
#include <esp_http_client.h>
#include <esp_ota_ops.h>
#include <mbedtls/sha256.h>
#include <algorithm>
#include <atomic>
#include <mutex>

#include "module_fw.h"
#include "sfctl_network.h"
#include "ota_policy.h"
#include "sfctl.h"
#include "version.h"

#ifdef SFCTL_DEV_ARDUINO_OTA
#include <ArduinoOTA.h>
#endif

namespace sfctl::ota {
namespace {

constexpr size_t MAX_INDEX = 128 * 1024;
constexpr uint32_t TRANSFER_MS = 180000;

#if CONFIG_IDF_TARGET_ESP32S3
constexpr uint16_t CHIP_ID = 9;
constexpr char CHIP[] = "ESP32-S3";
#elif CONFIG_IDF_TARGET_ESP32C3
constexpr uint16_t CHIP_ID = 5;
constexpr char CHIP[] = "ESP32-C3";
#else
constexpr uint16_t CHIP_ID = 0;
constexpr char CHIP[] = "ESP32";
#endif

enum class Phase { idle, check, list, queued, download, upload, reboot };
std::atomic<Phase> phase{Phase::idle};
std::atomic<bool> pendingBoot{false};
std::atomic<uint32_t> done{0}, total{0}, restartAt{0};
std::mutex stateLock;
std::mutex transferLock;
Image available;
Image queued;                  // what Phase::queued installs (stateLock)
std::vector<AppOffer> apps;    // from the last app list (stateLock)
bool appsListed = false, listPrereleases = false;
const char *failure = nullptr;
bool busReady = false;
std::atomic<bool> started{false};
bool checkingEnabled = false, prereleases = false, automatic = false;
bool counting = true;          // anonymous update counts, on unless turned off (stateLock)
bool checkRequested = false;   // Check now: run the next check without waiting for the daily interval (stateLock)
uint64_t lastCheckEpoch = 0;
String moduleCatalog;   // what the last check did with module images (stateLock)

bool busy(Phase current) { return current != Phase::idle; }

void fail(const char *reason) {
  std::lock_guard<std::mutex> guard(stateLock);
  failure = reason;
}

class Http {
 public:
  explicit Http(const char *url) {
    esp_http_client_config_t config{};
    config.url = url;
    config.crt_bundle_attach = esp_crt_bundle_attach;
    config.disable_auto_redirect = true;
    config.timeout_ms = 5000;
    handle = esp_http_client_init(&config);
  }

  ~Http() {
    if (handle) {
      esp_http_client_close(handle);
      esp_http_client_cleanup(handle);
    }
  }

  bool open() {
    if (!handle || esp_http_client_open(handle, 0) != ESP_OK) return false;
    length = esp_http_client_fetch_headers(handle);
    return esp_http_client_get_status_code(handle) == 200 &&
           (length >= 0 || esp_http_client_is_chunked_response(handle));
  }

  int read(uint8_t *out, size_t size) {
    return esp_http_client_read(handle, reinterpret_cast<char *>(out), size);
  }

  bool complete() const { return esp_http_client_is_complete_data_received(handle); }

  int64_t length = 0;

 private:
  esp_http_client_handle_t handle = nullptr;
};

bool countingOn() {
  std::lock_guard<std::mutex> guard(stateLock);
  return counting;
}

// One GET to the update counter; the reply is ignored beyond its status. Returns false when it wasn't counted.
bool sendCount(const std::string &path) {
  const auto url = countUrl(COUNT_URL, path);
  if (url.empty()) return false;
  static const std::string agent = std::string("split-flap-controller/" SFCTL_VERSION " (") + CHIP + ")";
  esp_http_client_config_t config{};
  config.url = url.c_str();
  config.user_agent = agent.c_str();
  config.crt_bundle_attach = esp_crt_bundle_attach;
  config.timeout_ms = 5000;
  const auto handle = esp_http_client_init(&config);
  if (!handle) return false;
  const bool sent = esp_http_client_perform(handle) == ESP_OK && esp_http_client_get_status_code(handle) / 100 == 2;
  esp_http_client_cleanup(handle);
  return sent;
}

// A catalog install is counted by the new image once it has been confirmed, so only working updates count:
// download() leaves the path in NVS before the restart, and the first boot of that image sends it.
constexpr char PENDING_COUNT[] = "count";

void reportInstall() {
  Preferences settings;
  if (!settings.begin("sfupdate") || !settings.isKey(PENDING_COUNT)) return;
  const String pending = settings.getString(PENDING_COUNT);
  if (pending != countPath(SFCTL_PROJECT, SFCTL_VERSION, SFCTL_BOARD).c_str() || !countingOn() ||
      sendCount(pending.c_str()))
    settings.remove(PENDING_COUNT);   // a failed send stays for the next boot
}

int readHttp(void *context, uint8_t *out, size_t size) {
  return static_cast<Http *>(context)->read(out, size);
}

bool matchField(const char *value, size_t capacity, const std::string &expected) {
  const char *end = static_cast<const char *>(memchr(value, 0, capacity));
  return end && size_t(end - value) == expected.size() && !memcmp(value, expected.data(), expected.size());
}

bool validIdentity(const uint8_t *bytes, bool replaceApp, const Image *image) {
  esp_app_desc_t description{};
  memcpy(&description, bytes + 32, sizeof description);
  if (bytes[0] != 0xe9 || (bytes[12] | (uint16_t(bytes[13]) << 8)) != CHIP_ID ||
      description.magic_word != ESP_APP_DESC_MAGIC_WORD) return false;
  if (image) {
    return matchField(description.version, sizeof description.version, image->version) &&
           matchField(description.project_name, sizeof description.project_name, image->project + "/" + SFCTL_BOARD) &&
           (replaceApp || image->project == SFCTL_PROJECT);
  }
  if (!replaceApp) return matchField(description.project_name, sizeof description.project_name, SFCTL_IDENTITY);

  const char *end = static_cast<const char *>(memchr(description.project_name, 0, sizeof description.project_name));
  if (!end) return false;
  const std::string identity(description.project_name, size_t(end - description.project_name));
  const auto separator = identity.find('/');
  return separator != std::string::npos && separator != 0 && identity.substr(separator + 1) == SFCTL_BOARD &&
         identity.substr(0, separator).find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789-") == std::string::npos;
}

const char *writeImage(size_t bytes, bool replaceApp, Read read, void *context, const Image *image, Http *http) {
  const auto *slot = esp_ota_get_next_update_partition(nullptr);
  if (!slot || slot == esp_ota_get_running_partition() || bytes > slot->size || bytes < 32 + sizeof(esp_app_desc_t))
    return "Image does not fit an inactive OTA slot";

  uint8_t buffer[2048];
  constexpr size_t HEADER = 32 + sizeof(esp_app_desc_t);
  const uint32_t start = millis();
  size_t filled = 0;
  while (filled < HEADER) {
    const int count = read(context, buffer + filled, HEADER - filled);
    if (count <= 0 || millis() - start > TRANSFER_MS) return "Incomplete firmware header";
    filled += count;
  }
  if (!validIdentity(buffer, replaceApp, image)) return "Firmware chip, board, project or version does not match";

  esp_ota_handle_t handle;
  if (esp_ota_begin(slot, OTA_WITH_SEQUENTIAL_WRITES, &handle) != ESP_OK) return "Could not open inactive OTA slot";
  mbedtls_sha256_context sha;
  mbedtls_sha256_init(&sha);
  int hashError = mbedtls_sha256_starts(&sha, 0);
  size_t written = 0;
  const char *error = nullptr;
  while (true) {
    hashError |= mbedtls_sha256_update(&sha, buffer, filled);
    if (esp_ota_write(handle, buffer, filled) != ESP_OK) { error = "Could not write OTA slot"; break; }
    written += filled;
    done.store(written);
    if (written == bytes) break;
    if (millis() - start > TRANSFER_MS) { error = "Firmware transfer timed out"; break; }
    const int count = read(context, buffer, std::min(sizeof buffer, bytes - written));
    if (count <= 0) { error = "Firmware transfer ended early"; break; }
    filled = count;
  }
  std::array<uint8_t, 32> digest{};
  hashError |= mbedtls_sha256_finish(&sha, digest.data());
  mbedtls_sha256_free(&sha);
  if (!error && http && !http->complete()) {
    uint8_t extra;
    if (http->read(&extra, 1) != 0 || !http->complete()) error = "Firmware response has an unexpected length";
  }
  if (!error && (hashError || (image && digest != image->hash))) error = "Firmware SHA-256 did not match";
  if (error) { esp_ota_abort(handle); return error; }
  if (esp_ota_end(handle) != ESP_OK) return "Invalid firmware image";
  if (esp_ota_set_boot_partition(slot) != ESP_OK) return "Could not activate the OTA slot";
  restartAt.store(millis());
  phase.store(Phase::reboot);
  return nullptr;
}

bool downloadIndex(String &bytes) {
  Http http(INDEX);
  if (!http.open() || http.length > int64_t(MAX_INDEX)) { fail("Firmware catalog unavailable"); return false; }
  if (http.length > 0 && !bytes.reserve(http.length)) {
    fail("Not enough memory for the firmware catalog");
    return false;
  }
  const uint32_t start = millis();
  uint8_t buffer[1024];
  while (!http.complete()) {
    const int count = http.read(buffer, sizeof buffer);
    if (count < 0 || millis() - start > TRANSFER_MS || bytes.length() + count > MAX_INDEX) {
      fail("Firmware catalog transfer failed");
      return false;
    }
    if (!count && !http.complete()) { fail("Firmware catalog transfer ended early"); return false; }
    if (!bytes.concat(reinterpret_cast<const char *>(buffer), count)) {
      fail("Not enough memory for the firmware catalog");
      return false;
    }
  }
  return true;
}

std::vector<ModuleImage> checkIndex() {
  String bytes;
  if (!downloadIndex(bytes)) return {};
  JsonDocument document;
  JsonDocument filter;
  filter["schema"] = true;
  auto release = filter["components"][SFCTL_PROJECT]["versions"][0].to<JsonObject>();
  release["version"] = true;
  release["prerelease"] = true;
  release["envs"][SFCTL_BOARD] = true;
  auto modules = filter["components"]["module"]["versions"][0].to<JsonObject>();
  modules["version"] = true;
  modules["prerelease"] = true;
  modules["images"] = true;
  if (deserializeJson(document, bytes, DeserializationOption::Filter(filter)) || document["schema"] != 1) {
    fail("Firmware catalog format is invalid");
    return {};
  }
  const auto *slot = esp_ota_get_next_update_partition(nullptr);
  std::lock_guard<std::mutex> guard(stateLock);
  available = slot ? select(document.as<JsonObjectConst>(), SFCTL_PROJECT, SFCTL_BOARD, CHIP,
                            SFCTL_VERSION, prereleases, slot->size) : Image{};
  return selectModules(document.as<JsonObjectConst>(), prereleases, modulefw::MAX_PACKAGE);   // as upload() takes
}

void fetchApps() {
  String bytes;
  if (!downloadIndex(bytes)) return;
  JsonDocument document;
  JsonDocument filter;
  filter["schema"] = true;
  auto component = filter["components"]["*"].to<JsonObject>();
  component["name"] = true;
  auto release = component["versions"][0].to<JsonObject>();
  release["version"] = true;
  release["prerelease"] = true;
  release["controller"] = true;
  release["envs"][SFCTL_BOARD] = true;
  if (deserializeJson(document, bytes, DeserializationOption::Filter(filter)) || document["schema"] != 1) {
    fail("Firmware catalog format is invalid");
    return;
  }
  const auto *slot = esp_ota_get_next_update_partition(nullptr);
  std::lock_guard<std::mutex> guard(stateLock);
  apps = slot ? selectApps(document.as<JsonObjectConst>(), SFCTL_BOARD, CHIP, listPrereleases, slot->size)
              : std::vector<AppOffer>{};
  appsListed = true;
}

// Reads the HTTP body for the module image store and hashes it on the way.
struct HashedHttp {
  Http *http;
  mbedtls_sha256_context sha;
  const std::array<uint8_t, 32> *expected;
};

bool matchesCatalog(void *context) {
  auto &source = *static_cast<HashedHttp *>(context);
  std::array<uint8_t, 32> digest{};
  mbedtls_sha256_finish(&source.sha, digest.data());
  return digest == *source.expected;
}

int readHashed(void *context, uint8_t *out, size_t size) {
  auto &source = *static_cast<HashedHttp *>(context);
  const int count = source.http->read(out, size);
  if (count > 0) mbedtls_sha256_update(&source.sha, out, count);
  return count;
}

// Downloads each catalog module image that is newer than the newest one held for its chip and revision.
void fetchModules(const std::vector<ModuleImage> &offered) {
  size_t fetched = 0;
  const char *problem = nullptr;
  for (const auto &image : offered) {
    modulefw::Image held{};
    if (modulefw::newestFor(image.chip, image.revision, held) && held.version >= image.number) continue;
    Http http(image.url.c_str());
    if (!http.open() || (http.length > 0 && uint64_t(http.length) != image.size)) {
      problem = "Module image download unavailable";
      continue;
    }
    HashedHttp source{&http, {}, &image.hash};
    mbedtls_sha256_init(&source.sha);
    mbedtls_sha256_starts(&source.sha, 0);
    // The catalog's SHA-256 is checked before the image becomes visible, so a mismatch is never installable.
    const char *why = modulefw::upload(image.name.c_str(), image.size, readHashed, &source, matchesCatalog);
    mbedtls_sha256_free(&source.sha);
    if (why) problem = why;
    else ++fetched;
    if (!why && countingOn()) sendCount(countPath("module", image.version, image.env));
  }
  std::lock_guard<std::mutex> guard(stateLock);
  if (problem) moduleCatalog = problem;
  else if (fetched) moduleCatalog = String("Downloaded ") + fetched + " module image" + (fetched == 1 ? "" : "s");
  else moduleCatalog = offered.empty() ? "No module images in the catalog" : "Module images are up to date";
}


void download() {
  Image image;
  {
    std::lock_guard<std::mutex> guard(stateLock);
    image = queued;
    failure = nullptr;
  }
  if (!image.size) { fail("Check for a firmware update first"); return; }
  const bool replace = image.project != SFCTL_PROJECT;
  Http http(image.url.c_str());
  if (!http.open() || (http.length > 0 && uint64_t(http.length) != image.size)) {
    fail("Firmware download unavailable or size did not match");
    return;
  }
  done.store(0);
  total.store(image.size);
  phase.store(Phase::download);
  if (const auto error = writeImage(image.size, replace, readHttp, &http, &image, &http)) {
    fail(error);
    return;
  }
  Preferences settings;
  if (settings.begin("sfupdate")) settings.putString(PENDING_COUNT, countPath(image.project, image.version, SFCTL_BOARD).c_str());
}

void worker(void *) {
#ifdef SFCTL_DEV_ARDUINO_OTA
  bool devStarted = false;
#ifdef SFCTL_DEV_PASSWORD_HASH
  constexpr bool devEnabled = true;
  ArduinoOTA.setPasswordHash(SFCTL_LITERAL(SFCTL_DEV_PASSWORD_HASH));
  ArduinoOTA.setMdnsEnabled(false);  // The network service already owns the controller hostname.
#else
  constexpr bool devEnabled = false;
#endif
#endif
  bool pending = pendingBoot.load();
  bool reported = false;   // reportInstall() runs once per boot, after the image is confirmed
  for (;;) {
    const uint32_t now = millis();
    if (pending) {
      const auto decision = bootDecision(now, busReady && busWorkerReady(),
                                         network::status().ssid[0] != 0 && !network::radioOff(), network::up());
      if (decision == BootDecision::confirm) {
        if (esp_ota_mark_app_valid_cancel_rollback() == ESP_OK) { pending = false; pendingBoot.store(false); }
        else if (now >= ROLLBACK_MS) esp_ota_mark_app_invalid_rollback_and_reboot();
      } else if (decision == BootDecision::rollback) {
        esp_ota_mark_app_invalid_rollback_and_reboot();
      }
    }
    const auto current = phase.load();
    if (current == Phase::reboot && now - restartAt.load() >= 1000) ESP.restart();
    if (!pending && current == Phase::queued) {
      download();
      if (phase.load() != Phase::reboot) phase.store(Phase::idle);
    } else if (!pending && current == Phase::list) {
      fetchApps();
      phase.store(Phase::idle);
    } else if (!pending && current == Phase::idle && network::up()) {
      const auto clock = network::clock();
      const uint64_t epoch = clock.synced && clock.epoch > 0 ? clock.epoch : 0;
      if (epoch && !reported) {   // TLS needs the clock
        reported = true;
        reportInstall();
      }
      bool check = false;
      {
        std::lock_guard<std::mutex> guard(stateLock);
        auto expected = Phase::idle;
        if (checkingEnabled && epoch &&
            (checkRequested || !lastCheckEpoch || epoch >= lastCheckEpoch + CHECK_MS / 1000) &&
            phase.compare_exchange_strong(expected, Phase::check)) {
          checkRequested = false;
          Preferences settings;
          check = settings.begin("sfupdate") && settings.putULong64("last_check", epoch) == sizeof epoch;
          if (check) {
            lastCheckEpoch = epoch;
            available = {};
            failure = nullptr;
            done.store(0);
            total.store(0);
          } else {
            failure = "Could not save the firmware check time";
            phase.store(Phase::idle);
          }
        }
      }
      if (check) {
        const auto offered = checkIndex();
        fetchModules(offered);
        std::lock_guard<std::mutex> guard(stateLock);
        if (checkingEnabled && automatic && available.size) queued = available;
        phase.store(checkingEnabled && automatic && available.size ? Phase::queued : Phase::idle);
      }
    }
#ifdef SFCTL_DEV_ARDUINO_OTA
    if (devEnabled && !pending && phase.load() == Phase::idle && network::up()) {
      if (!devStarted) { ArduinoOTA.begin(); devStarted = true; }
      std::unique_lock<std::mutex> flash(transferLock, std::try_to_lock);
      if (flash.owns_lock() && phase.load() == Phase::idle) ArduinoOTA.handle();
    }
#endif
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

}  // namespace

bool begin(bool initialized) {
  busReady = initialized;
  const auto *running = esp_ota_get_running_partition();
  esp_ota_img_states_t state;
  pendingBoot.store(running && esp_ota_get_state_partition(running, &state) == ESP_OK &&
                    state == ESP_OTA_IMG_PENDING_VERIFY);
  {
    std::lock_guard<std::mutex> guard(stateLock);
    Preferences settings;
    if (settings.begin("sfupdate", true)) {
      const uint8_t flags = settings.getUChar("policy", 0);
      checkingEnabled = flags & 1;
      prereleases = flags & 2;
      automatic = flags & 4;
      counting = !(flags & 8);   // stored inverted, so counts are on by default
      lastCheckEpoch = settings.getULong64("last_check", 0);
    }
  }
  started = xTaskCreate(worker, "sfupdate", 8192, nullptr, tskIDLE_PRIORITY + 1, nullptr) == pdPASS;
  if (!started.load() && pendingBoot.load()) ESP.restart();
  return started.load();
}

void status(JsonObject output) {
  std::lock_guard<std::mutex> guard(stateLock);
  const auto current = phase.load();  // one reading, so busy, listing and the app list agree
  output["enabled"] = checkingEnabled;
  output["prereleases"] = prereleases;
  output["automatic"] = automatic;
  if (COUNT_URL[0]) output["count"] = counting;   // absent when the build has no update counts
  output["version"] = SFCTL_VERSION;
  output["project"] = SFCTL_PROJECT;
  output["controllerVersion"] = SFCTL_CONTROLLER_BASE;
  output["board"] = SFCTL_BOARD;
  output["available"] = available.version;
  output["busy"] = busy(current);
  output["received"] = done.load();
  output["total"] = total.load();
  if (failure) output["error"] = failure;
  if (moduleCatalog.length()) output["moduleImages"] = moduleCatalog;
  output["listing"] = current == Phase::list;
  output["checking"] = checkRequested || current == Phase::check;
  if (lastCheckEpoch) output["lastCheck"] = lastCheckEpoch;
  if (appsListed) {
    auto list = output["apps"].to<JsonArray>();
    for (const auto &offer : apps) {
      auto item = list.add<JsonObject>();
      item["project"] = offer.project;
      item["name"] = offer.name;
      item["version"] = offer.image.version;
      item["prerelease"] = offer.prerelease;
      if (!offer.controller.empty()) item["controllerVersion"] = offer.controller;
      item["running"] = offer.project == SFCTL_PROJECT;
    }
  }
}

void homeAssistantState(JsonObject output) {
  std::lock_guard<std::mutex> guard(stateLock);
  output["installed_version"] = SFCTL_VERSION;
  output["latest_version"] = available.size ? available.version.c_str() : SFCTL_VERSION;
  const auto current = phase.load();
  const bool updating = current == Phase::download || current == Phase::upload || current == Phase::reboot;
  output["in_progress"] = updating;
  if (updating && total.load()) output["update_percentage"] = uint64_t(done.load()) * 100 / total.load();
}

bool configure(JsonObjectConst input) {
  if (!input["enabled"].is<bool>() || !input["prereleases"].is<bool>() || !input["automatic"].is<bool>() ||
      (!input["count"].isUnbound() && !input["count"].is<bool>())) return false;
  const bool enable = input["enabled"];
  const bool pre = input["prereleases"];
  const bool autoUpdate = input["automatic"];
  std::lock_guard<std::mutex> guard(stateLock);
  if (busy(phase.load())) return false;
  const bool count = input["count"] | counting;   // optional: older pages don't send it
  Preferences settings;
  const uint8_t flags = (enable ? 1 : 0) | (pre ? 2 : 0) | (autoUpdate ? 4 : 0) | (count ? 0 : 8);
  if (!settings.begin("sfupdate") || settings.putUChar("policy", flags) != 1) return false;
  if (!enable || pre != prereleases) available = {};
  if (!enable) checkRequested = false;
  checkingEnabled = enable;
  prereleases = pre;
  automatic = autoUpdate;
  counting = count;
  return true;
}

bool install() {
  std::lock_guard<std::mutex> guard(stateLock);
  auto expected = Phase::idle;
  if (!started || pendingBoot.load() || !checkingEnabled || !available.size || !network::up() ||
      !phase.compare_exchange_strong(expected, Phase::queued)) return false;
  queued = available;
  return true;
}

bool checkNow() {
  std::lock_guard<std::mutex> guard(stateLock);
  const auto clock = network::clock();   // the worker needs the time for TLS and the check record
  if (!started || pendingBoot.load() || !checkingEnabled || !network::up() || !clock.synced || !clock.epoch ||
      busy(phase.load())) return false;
  checkRequested = true;
  failure = nullptr;
  return true;
}

bool listApps(bool includePrereleases) {
  std::lock_guard<std::mutex> guard(stateLock);
  auto expected = Phase::idle;
  if (!started || pendingBoot.load() || !network::up() || !phase.compare_exchange_strong(expected, Phase::list))
    return false;
  listPrereleases = includePrereleases;
  apps.clear();  // a listing that fails publishes nothing, not the previous list
  appsListed = false;
  failure = nullptr;
  done.store(0);
  total.store(0);
  return true;
}

bool installApp(const char *project) {
  std::lock_guard<std::mutex> guard(stateLock);
  const auto offer = std::find_if(apps.begin(), apps.end(), [&](const AppOffer &app) { return app.project == project; });
  auto expected = Phase::idle;
  if (!project || offer == apps.end() || !started || pendingBoot.load() || !network::up() ||
      !phase.compare_exchange_strong(expected, Phase::queued)) return false;
  queued = offer->image;
  return true;
}

const char *upload(size_t size, bool replaceApp, Read read, void *context) {
  std::unique_lock<std::mutex> flash(transferLock, std::try_to_lock);
  auto expected = Phase::idle;
  if (!flash.owns_lock() || !started || pendingBoot.load() || !phase.compare_exchange_strong(expected, Phase::upload)) return "Firmware updater is busy or unavailable";
  done.store(0);
  total.store(size);
  fail(nullptr);
  const auto error = writeImage(size, replaceApp, read, context, nullptr, nullptr);
  if (error) {
    fail(error);
    phase.store(Phase::idle);
  }
  return error;
}

}  // namespace sfctl::ota
