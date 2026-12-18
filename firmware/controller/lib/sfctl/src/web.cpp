#include "web.h"
#include "board_services.h"
#include "ota.h"
#include "version.h"
#include "ha.h"
#include "module_fw.h"

#include <Arduino.h>
#if __has_include(<mbedtls/pkcs5.h>)
#include <mbedtls/pkcs5.h>
#else
#include <mbedtls/private/pkcs5.h>
#endif
#include <LittleFS.h>
#include <Preferences.h>
#include <esp_http_server.h>
#include <esp_random.h>
#include <freertos/queue.h>
#include <array>
#include <atomic>
#include <memory>
#include <mutex>
#include <utility>

#include "runtime.h"
#include "web_validation.h"

namespace sfctl {
namespace web {
namespace {

using namespace sfbus;

constexpr size_t MAX_BOARD = 32 * 1024;
constexpr size_t MAX_REQUEST = MAX_BOARD + MAX_ADDR * 512 + 4096;
constexpr size_t MAX_EVENTS = 4;
constexpr char BOARD_PATH[] = "/board.json";
constexpr char BOARD_TEMP[] = "/board.tmp";
constexpr char ADMIN_NS[] = "sfweb";

struct Entry {
  Module module{};
  std::array<int32_t, K_COUNT> settings{};
  bool saved = false;
};

struct Snapshot {
  Entry data[MAX_ADDR + 1];
  uint32_t timeouts = 0, timeoutsPerMinute = 0;
  String appMode;
};

struct Admin {
  uint8_t salt[16];
  uint8_t digest[32];
};

enum class Kind : uint8_t { action, readSettings, saveSettings, forget, board, restore, app, moduleUpdate,
                            moduleUpdateOutdated, moduleErase, map };

struct Job {
  Kind kind;
  uint32_t id = 0;
  uint8_t address = 0, flap = 0;
  uint16_t row = 0, column = 0;  // Kind::map: the cell to bind the module's UID to
  String uid;                     // Kind::map / moduleErase: the module the caller saw at address (empty = whoever is there)
  Action action = Action::invalid;
  String content;
  String path;
  bool write = false;
};

struct Result {
  uint32_t id = 0;
  bool ready = false;
  String payload;
};

App *app = nullptr;
QueueHandle_t jobs = nullptr;
httpd_handle_t server = nullptr;
std::atomic<bool> serving{false};
std::atomic<bool> portBusy{false};
std::atomic<uint32_t> revision{0};
std::atomic<uint32_t> restartAt{0};   // POST /api/restart: millis() + 1 (0 = none), so the reply goes out first
std::shared_ptr<const Snapshot> sharedState;
std::shared_ptr<const String> boardText;
std::mutex jobsLock, eventLock;
Result results[16];
uint32_t nextId = 0;
std::array<httpd_req_t *, MAX_EVENTS> clients{};
Admin admin{};
bool authEnabled = false;

String readBoard() {
  File file = LittleFS.open(BOARD_PATH, "r");
  return file && file.size() <= MAX_BOARD ? file.readString() : String("{}");
}

void refreshBoard() {
  std::shared_ptr<const String> value = std::make_shared<const String>(readBoard());
  std::atomic_store(&boardText, value);
}

void publish() {
  auto update = std::make_shared<Snapshot>();
  update->timeouts = sfctl::timeouts();
  static uint32_t counters[60]{};
  static uint32_t previous = 0;
  static unsigned second = 0;
  counters[second] = update->timeouts >= previous ? update->timeouts - previous : update->timeouts;
  previous = update->timeouts;
  second = (second + 1) % (sizeof counters / sizeof counters[0]);
  for (const auto count : counters) update->timeoutsPerMinute += count;
  if (app) update->appMode = app->webMode();
  for (int a = 1; a <= MAX_ADDR; ++a) {
    auto &entry = update->data[a];
    entry.module = *sfctl::module(a);
    entry.saved = sfctl::getSaved(a, entry.settings.data());
  }
  std::shared_ptr<const Snapshot> immutable = update;
  std::atomic_store(&sharedState, immutable);
  ++revision;
}

void uidToText(const Ping &ping, char (&out)[27]) {
  snprintf(out, sizeof out, "%08lx-%08lx-%08lx", static_cast<unsigned long>(ping.uid[0]),
           static_cast<unsigned long>(ping.uid[1]), static_cast<unsigned long>(ping.uid[2]));
}

bool enqueue(std::unique_ptr<Job> work, uint32_t &id) {
  if (!jobs) return false;
  std::lock_guard<std::mutex> lock(jobsLock);
  if (++nextId == 0) ++nextId;
  auto &slot = results[nextId % (sizeof results / sizeof results[0])];
  if (slot.id && !slot.ready) return false;
  id = work->id = nextId;
  Job *raw = work.get();
  if (xQueueSend(jobs, &raw, 0) != pdTRUE) return false;
  work.release();   // The console task takes ownership.
  slot = {id, false, {}};
  return true;
}

void complete(uint32_t id, JsonDocument &message) {
  String body;
  serializeJson(message, body);
  std::lock_guard<std::mutex> lock(jobsLock);
  auto &slot = results[id % (sizeof results / sizeof results[0])];
  if (slot.id == id) slot = {id, true, std::move(body)};
}

esp_err_t json(httpd_req_t *request, const String &body, const char *status = "200 OK") {
  httpd_resp_set_status(request, status);
  httpd_resp_set_type(request, "application/json");
  httpd_resp_set_hdr(request, "Cache-Control", "no-store");
  return httpd_resp_send(request, body.c_str(), body.length());
}

esp_err_t json(httpd_req_t *request, JsonDocument &doc, const char *status = "200 OK") {
  String body;
  serializeJson(doc, body);
  return json(request, body, status);
}

esp_err_t error(httpd_req_t *request, const char *message, const char *status = "400 Bad Request") {
  JsonDocument doc;
  doc["error"] = message;
  return json(request, doc, status);
}

esp_err_t queue(httpd_req_t *request, std::unique_ptr<Job> work) {
  uint32_t id;
  if (!enqueue(std::move(work), id)) return error(request, "Job queue full", "503 Service Unavailable");
  JsonDocument doc;
  doc["job"] = id;
  return json(request, doc, "202 Accepted");
}

bool digest(const uint8_t *salt, const char *password, uint8_t *out) {
  return mbedtls_pkcs5_pbkdf2_hmac_ext(MBEDTLS_MD_SHA256,
      reinterpret_cast<const uint8_t *>(password), strlen(password), salt, sizeof Admin::salt,
      10000, sizeof Admin::digest, out) == 0;
}

bool authorized(httpd_req_t *request) {
  if (!authEnabled) return true;
  char entered[65];
  if (httpd_req_get_hdr_value_str(request, "X-Admin-Password", entered, sizeof entered) != ESP_OK) return false;
  uint8_t actual[sizeof Admin::digest];
  if (!digest(admin.salt, entered, actual)) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < sizeof actual; ++i) diff |= actual[i] ^ admin.digest[i];
  return diff == 0;
}

void loadAdmin() {
  Preferences settings;
  authEnabled = settings.begin(ADMIN_NS, true) && settings.getBytes("admin", &admin, sizeof admin) == sizeof admin;
}

bool storeAdmin(const char *password) {
  Preferences settings;
  if (!settings.begin(ADMIN_NS, false)) return false;
  if (!*password) {
    if (settings.isKey("admin") && !settings.remove("admin")) return false;
    authEnabled = false;
    admin = {};
    return true;
  }
  Admin candidate{};
  esp_fill_random(candidate.salt, sizeof candidate.salt);
  if (!digest(candidate.salt, password, candidate.digest)) return false;
  if (settings.putBytes("admin", &candidate, sizeof candidate) != sizeof candidate) return false;
  admin = candidate;
  authEnabled = true;
  return true;
}

bool readBody(httpd_req_t *request, String &body) {
  if (!request->content_len || request->content_len > MAX_REQUEST || !body.reserve(request->content_len)) return false;
  char buffer[512];
  size_t remaining = request->content_len;
  while (remaining) {
    const int count = httpd_req_recv(request, buffer, std::min(sizeof buffer, remaining));
    if (count <= 0 || !body.concat(buffer, count)) return false;
    remaining -= count;
  }
  return true;
}

void addSettings(JsonObject target, const int32_t *source) {
  for (size_t i = 0; i < K_COUNT; ++i) target[KEY_NAMES[i]] = source[i];
}

void addPosition(JsonObject target, JsonObjectConst cell) {
  if (cell.isNull()) return;
  target["row"] = cell["row"];
  target["column"] = cell["column"];
  target["drum"] = cell["drum"];
}

esp_err_t statusPage(httpd_req_t *request, const Snapshot &current) {
  JsonDocument doc;
  auto info = network::status();
  const bool connected = info.state == NetworkState::online;
  const auto now = network::clock();
  doc["firmware"] = "controller";
  doc["build"] = SFCTL_VERSION;
  doc["project"] = SFCTL_PROJECT;
  doc["board"] = SFCTL_BOARD;
  carrier::status(doc["carrier"].to<JsonObject>());
  doc["uptimeMs"] = millis();
  doc["wifi"] = connected;
  doc["ssid"] = info.ssid;
  doc["ip"] = IPAddress(info.ip).toString();
  doc["rssi"] = info.rssi;
  doc["hostname"] = info.hostname;
  doc["networkJoining"] = info.provision == network::Provision::joining;
  doc["networkSetupFailed"] = info.provision == network::Provision::failed;
  doc["timeSynced"] = now.synced;
  if (now.synced) doc["epoch"] = now.epoch;
  if (app) {
    doc["app"] = app->name();
    doc["appSettings"] = app->hasWebSettings();
    doc["appStarterBoard"] = app->starterBoard() != nullptr;
  }
  doc["timeoutAttempts"] = current.timeouts;
  doc["timeoutsPerMinute"] = current.timeoutsPerMinute;
  if (current.appMode.length()) doc["appMode"] = current.appMode;
  doc["adminEnabled"] = authEnabled;
  doc["maxRequestBytes"] = MAX_REQUEST;
  return json(request, doc);
}

String modulesJson(const Snapshot &current, const String &board) {
  JsonDocument layout, doc;
  deserializeJson(layout, board);
  JsonObjectConst cells[MAX_ADDR + 1];
  for (JsonObjectConst cell : layout["cells"].as<JsonArrayConst>()) {
    const auto address = cell["address"].as<unsigned>();
    if (address && address <= MAX_ADDR && cell["uid"].isUnbound()) cells[address] = cell;
  }
  auto list = doc.to<JsonArray>();
  for (int a = 1; a <= MAX_ADDR; ++a) {
    const auto &entry = current.data[a];
    if (!entry.module.known && !entry.saved && cells[a].isNull()) continue;
    auto item = list.add<JsonObject>();
    item["address"] = a;
    item["known"] = entry.module.known;
    item["saved"] = entry.saved;
    const auto &module = entry.module;
    JsonObjectConst mapped;
    if (module.hasUid) {
      char uid[27];
      uidToText(module.ping, uid);
      for (JsonObjectConst cell : layout["cells"].as<JsonArrayConst>()) {
        if (cell["uid"] == uid) { mapped = cell; break; }
      }
    }
    const auto position = mapped.isNull() ? cells[a] : mapped;
    addPosition(item, position);
    if (module.enumPosition >= 0) {
      item["enumPosition"] = module.enumPosition + 1;
      if (!mapped.isNull()) item["enumMismatch"] = mapped["column"].as<unsigned>() != unsigned(module.enumPosition + 1);
    }
    if (module.hasUid) {
      char uid[27];
      uidToText(module.ping, uid);
      item["uid"] = String(uid);
      item["firmware"] = module.ping.fw;
      if (module.ping.bootloaderVersion) {
        item["applicationVersion"] = module.ping.applicationVersion;
        item["bootloaderVersion"] = module.ping.bootloaderVersion;
        item["chipId"] = module.ping.chip;
        item["boardRevision"] = module.ping.revision;
        modulefw::Image latest{};
        if (modulefw::newestFor(module.ping.chip, module.ping.revision, latest)) {
          item["latestVersion"] = latest.version;
          item["latestImage"] = latest.name;
          item["outdated"] = catalog::outdated(module.ping.bootloaderVersion, module.ping.applicationVersion, &latest);
        }
      }
    }
    if (module.hasStatus) {
      const auto &s = module.status;
      item["firmware"] = s.fw;
      item["mode"] = s.mode < sizeof MODE_NAMES / sizeof MODE_NAMES[0] ? MODE_NAMES[s.mode] : "?";
      item["homed"] = bool(s.flags & F_HOMED);
      if (s.flags & F_HOMED) item["flap"] = s.flapX100 / 100.0;
      item["currentMa"] = s.mA;
      item["stop"] = s.stop < sizeof STOP_NAMES / sizeof STOP_NAMES[0] ? STOP_NAMES[s.stop] : "?";
      item["lastSeenMsAgo"] = millis() - module.lastSeen;
    }
    const char *reason = "";
    const auto state = modulefw::state(a, reason);
    if (state != modulefw::State::none) {
      auto update = item["update"].to<JsonObject>();
      update["state"] = modulefw::stateName(state);
      if (*reason) update["reason"] = reason;
    }
  }
  String body;
  serializeJson(doc, body);
  return body;
}

esp_err_t backupPage(httpd_req_t *request, const Snapshot &current, const String &board) {
  JsonDocument layout, doc;
  deserializeJson(layout, board);
  doc["schema"] = 1;
  doc["board"].set(layout.as<JsonVariantConst>());
  auto mappings = doc["map"].to<JsonArray>();
  for (JsonObjectConst cell : layout["cells"].as<JsonArrayConst>()) {
    unsigned address = cell["address"].as<unsigned>();
    if (!address || address > MAX_ADDR) continue;
    char uid[27];
    if (!cell["uid"].isUnbound()) {
      ModuleUid parsed{};
      if (!parseUid(cell["uid"], parsed)) continue;
      uidText(parsed, uid);
    } else {
      if (!current.data[address].module.hasUid) continue;
      uidToText(current.data[address].module.ping, uid);
      bool alreadyMapped = false;
      for (JsonObjectConst existing : layout["cells"].as<JsonArrayConst>())
        if (existing["uid"] == uid) { alreadyMapped = true; break; }
      if (alreadyMapped) continue;
    }
    auto entry = mappings.add<JsonObject>();
    entry["uid"] = String(uid);
    entry["address"] = address;
    addPosition(entry, cell);
  }
  auto modules = doc["modules"].to<JsonArray>();
  for (int a = 1; a <= MAX_ADDR; ++a) {
    const auto &entry = current.data[a];
    if (!entry.saved) continue;
    auto item = modules.add<JsonObject>();
    item["address"] = a;
    if (entry.module.hasUid) {
      char uid[27];
      uidToText(entry.module.ping, uid);
      item["uid"] = String(uid);
    }
    addSettings(item["values"].to<JsonObject>(), entry.settings.data());
  }
  httpd_resp_set_hdr(request, "Content-Disposition", "attachment; filename=split-flap-backup.json");
  return json(request, doc);
}

esp_err_t jobPage(httpd_req_t *request, const char *number) {
  char *end;
  unsigned long id = strtoul(number, &end, 10);
  if (!id || *end || *number < '1' || *number > '9') return error(request, "Unknown job", "404 Not Found");
  Result result;
  {
    std::lock_guard<std::mutex> lock(jobsLock);
    result = results[id % (sizeof results / sizeof results[0])];
  }
  if (result.id != id) return error(request, "Unknown job", "404 Not Found");
  return result.ready ? json(request, result.payload) : json(request, String("{\"pending\":true}"), "202 Accepted");
}

esp_err_t openEvents(httpd_req_t *request) {
  std::unique_lock<std::mutex> lock(eventLock, std::try_to_lock);
  if (!lock.owns_lock()) return error(request, "Event streams busy", "503 Service Unavailable");
  for (auto &client : clients) {
    if (!serving.load() || client) continue;
    httpd_req_t *copy = nullptr;
    if (httpd_req_async_handler_begin(request, &copy) != ESP_OK) break;
    client = copy;
    httpd_resp_set_type(client, "text/event-stream");
    httpd_resp_set_hdr(client, "Cache-Control", "no-cache");
    return ESP_OK;
  }
  lock.unlock();
  return error(request, "Event streams busy", "503 Service Unavailable");
}

esp_err_t asset(httpd_req_t *request, const char *path) {
  const char *file = nullptr, *type = nullptr;
  if (!strcmp(path, "/") || !strcmp(path, "/index.html")) {
    file = "/index.html";
    type = "text/html; charset=utf-8";
  } else if (!strcmp(path, "/style.css")) {
    file = "/style.css";
    type = "text/css";
  } else if (!strcmp(path, "/app.js")) {
    file = "/app.js";
    type = "text/javascript";
  }
  if (!file) return error(request, "Not found", "404 Not Found");
  File content = LittleFS.open(String(file) + ".gz", "r");
  if (content) httpd_resp_set_hdr(request, "Content-Encoding", "gzip");
  else content = LittleFS.open(file, "r");
  if (!content) return error(request, "Web assets are missing from LittleFS", "503 Service Unavailable");

  httpd_resp_set_type(request, type);
  httpd_resp_set_hdr(request, "X-Content-Type-Options", "nosniff");
  httpd_resp_set_hdr(request, "Content-Security-Policy",
                      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  char buffer[1024];
  while (content.available()) {
    const size_t len = content.read(reinterpret_cast<uint8_t *>(buffer), sizeof buffer);
    if (!len || httpd_resp_send_chunk(request, buffer, len) != ESP_OK) return ESP_FAIL;
  }
  return httpd_resp_send_chunk(request, nullptr, 0);
}

esp_err_t readRoute(httpd_req_t *request) {
  const char *path = request->uri;
  if (strncmp(path, "/api/", 5)) return asset(request, path);
  if (!strcmp(path, "/api/events")) return openEvents(request);

  const auto current = std::atomic_load(&sharedState);
  const auto board = std::atomic_load(&boardText);
  if (!current || !board) return error(request, "Controller is starting", "503 Service Unavailable");
  if (!strcmp(path, "/api/update")) {
    JsonDocument doc;
    ota::status(doc.to<JsonObject>());
    return json(request, doc);
  }
  if (!strcmp(path, "/api/status")) return statusPage(request, *current);
  if (!strcmp(path, "/api/modules")) return json(request, modulesJson(*current, *board));
  if (!strcmp(path, "/api/board")) return json(request, *board);
  if (!strcmp(path, "/api/board/starter")) {
    const char *starter = app ? app->starterBoard() : nullptr;
    return starter ? json(request, String(starter)) : error(request, "This app has no starter layout", "404 Not Found");
  }
  if (!strcmp(path, "/api/module-images")) {
    JsonDocument doc;
    auto list = doc["images"].to<JsonArray>();
    modulefw::Image images[16];
    const size_t count = modulefw::images(images, 16);
    for (size_t i = 0; i < count; ++i) {
      auto item = list.add<JsonObject>();
      item["name"] = images[i].name;
      item["size"] = images[i].size;
      item["version"] = images[i].version;
      item["chipId"] = images[i].chip;
      item["boardRevision"] = images[i].revision;
    }
    modulefw::status(doc["update"].to<JsonObject>());
    return json(request, doc);
  }
  if (!strcmp(path, "/api/backup")) return backupPage(request, *current, *board);
  if (!strcmp(path, "/api/controls")) {
    JsonDocument doc;
    ha::controls(doc.to<JsonObject>());
    return json(request, doc);
  }
  if (!strncmp(path, "/api/jobs/", 10)) return jobPage(request, path + 10);
  if (!strcmp(path, "/api/settings/board")) {
    JsonDocument doc;
    carrier::settings(doc.to<JsonObject>());
    return json(request, doc);
  }
  if (!strcmp(path, "/api/settings/network")) {
    const auto info = network::status();
    JsonDocument doc;
    doc["ssid"] = info.ssid;
    doc["hostname"] = info.hostname;
    doc["timezone"] = info.timezone;
    return json(request, doc);
  }
  if (!strcmp(path, "/api/settings/mqtt")) {
    JsonDocument doc;
    ha::settings(doc.to<JsonObject>());
    return json(request, doc);
  }
  if (!strcmp(path, "/api/settings/admin")) {
    JsonDocument doc;
    doc["enabled"] = authEnabled;
    return json(request, doc);
  }

  uint8_t address;
  const char *part;
  if (moduleRoute(path, MAX_ADDR, address, part) && !strcmp(part, "settings")) {
    std::unique_ptr<Job> work(new Job{Kind::readSettings});
    work->address = address;
    return queue(request, std::move(work));
  }
  if (app && (!strcmp(path, "/api/settings/app") || !strncmp(path, "/api/app/", 9))) {
    std::unique_ptr<Job> work(new Job{Kind::app});
    work->path = !strcmp(path, "/api/settings/app") ? "settings" : path + 9;
    return queue(request, std::move(work));
  }
  return error(request, "Not found", "404 Not Found");
}

esp_err_t writeRoute(httpd_req_t *request) {
  if (!authorized(request)) return error(request, "Admin password required", "401 Unauthorized");
  char contentType[64];
  if (request->method == HTTP_POST && !strcmp(request->uri, "/api/update/image")) {
    if (httpd_req_get_hdr_value_str(request, "Content-Type", contentType, sizeof contentType) != ESP_OK ||
        strcasecmp(contentType, "application/octet-stream"))
      return error(request, "Use application/octet-stream", "415 Unsupported Media Type");
    char replace[8]{};
    const bool replaceApp = httpd_req_get_hdr_value_str(request, "X-Replace-App", replace, sizeof replace) == ESP_OK &&
                            !strcmp(replace, "true");
    const auto read = [](void *context, uint8_t *out, size_t size) {
      return httpd_req_recv(static_cast<httpd_req_t *>(context), reinterpret_cast<char *>(out), size);
    };
    const char *why = ota::upload(request->content_len, replaceApp, read, request);
    if (why) {
      httpd_resp_set_hdr(request, "Connection", "close");
      error(request, why);
      return ESP_FAIL;  // the client may still be streaming a rejected image
    }
    return json(request, String("{\"ok\":true}"));
  }
  constexpr char imagePrefix[] = "/api/module-images/";
  if (request->method == HTTP_POST && !strncmp(request->uri, imagePrefix, sizeof imagePrefix - 1)) {
    char name[catalog::MAX_NAME + 8]{};
    strlcpy(name, request->uri + sizeof imagePrefix - 1, sizeof name);
    char *suffix = strstr(name, "/delete");
    if (suffix && !strcmp(suffix, "/delete")) {
      *suffix = 0;
      const char *why = modulefw::remove(name);
      return why ? error(request, why) : json(request, String("{\"ok\":true}"));
    }
    if (httpd_req_get_hdr_value_str(request, "Content-Type", contentType, sizeof contentType) != ESP_OK ||
        strcasecmp(contentType, "application/octet-stream"))
      return error(request, "Use application/octet-stream", "415 Unsupported Media Type");
    const auto read = [](void *context, uint8_t *out, size_t size) {
      return httpd_req_recv(static_cast<httpd_req_t *>(context), reinterpret_cast<char *>(out), size);
    };
    const char *why = modulefw::upload(name, request->content_len, read, request);
    if (why) {
      httpd_resp_set_hdr(request, "Connection", "close");
      error(request, why);
      return ESP_FAIL;  // the client may still be streaming a rejected image
    }
    return json(request, String("{\"ok\":true}"));
  }
  constexpr char jsonType[] = "application/json";
  if (httpd_req_get_hdr_value_str(request, "Content-Type", contentType, sizeof contentType) != ESP_OK ||
      strncasecmp(contentType, jsonType, sizeof jsonType - 1) ||
      (contentType[sizeof jsonType - 1] && contentType[sizeof jsonType - 1] != ';'))
    return error(request, "Use application/json", "415 Unsupported Media Type");
  if (request->content_len > MAX_REQUEST) {
    const String message = String("JSON request exceeds ") + MAX_REQUEST + " bytes";
    return error(request, message.c_str(), "413 Payload Too Large");
  }
  const bool isPut = request->method == HTTP_PUT;
  const char *path = request->uri;
  String body;
  JsonDocument doc;
  if ((isPut || request->content_len) &&
      (!readBody(request, body) || deserializeJson(doc, body) || !doc.is<JsonObject>()))
    return error(request, "Expected a JSON object");

  if (!isPut && !strcmp(path, "/api/restart")) {
    if (modulefw::busy()) return error(request, "A module update is running", "409 Conflict");
    restartAt.store((millis() + 500) | 1);
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (isPut && !strcmp(path, "/api/settings/board")) {
    if (!carrier::configure(doc.as<JsonObjectConst>())) return error(request, "Invalid board settings or carrier unavailable");
    return json(request, String("{\"ok\":true}"));
  }
  if (!isPut && !strncmp(path, "/api/controls/", 14)) {
    const JsonVariantConst value = doc["value"];
    // Only a missing value means PRESS; null or any other type is refused rather than pressing a button.
    if (!value.isUnbound() && (value.isNull() || !value.is<const char *>()))
      return error(request, "Expected value as a string");
    if (const char *why = ha::command(path + 14, value | "PRESS")) {
      const char *status = !strcmp(why, "No such control") ? "404 Not Found"
                           : !strcmp(why, "Display off") || !strncmp(why, "Controller busy", 15) ? "503 Service Unavailable"
                           : "400 Bad Request";
      return error(request, why, status);
    }
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (isPut && !strcmp(path, "/api/update")) {
    if (!ota::configure(doc.as<JsonObjectConst>())) return error(request, "Invalid update settings or updater busy");
    return json(request, String("{\"ok\":true}"));
  }
  if (!isPut && !strcmp(path, "/api/update/check")) {
    if (!ota::checkNow()) return error(request, "Enable update checks first, or the updater is busy, offline or still setting its clock", "409 Conflict");
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (!isPut && !strcmp(path, "/api/update/install")) {
    if (!ota::install()) return error(request, "No firmware update available or updater busy", "409 Conflict");
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (!isPut && !strcmp(path, "/api/update/apps")) {
    if (!doc["prereleases"].isUnbound() && !doc["prereleases"].is<bool>()) return error(request, "Expected prereleases true or false");
    if (!ota::listApps(doc["prereleases"] | false)) return error(request, "Updater busy or offline", "409 Conflict");
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (!isPut && !strcmp(path, "/api/update/apps/install")) {
    if (!doc["project"].is<const char *>() || !ota::installApp(doc["project"]))
      return error(request, "App not in the last list, or updater busy", "409 Conflict");
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }
  if (isPut && !strcmp(path, "/api/settings/mqtt")) {
    if (!ha::configure(doc.as<JsonObjectConst>())) return error(request, "Invalid MQTT profile or settings could not be stored");
    return json(request, String("{\"ok\":true}"));
  }
  if (isPut && !strcmp(path, "/api/settings/admin")) {
    if (!doc["password"].is<const char *>()) return error(request, "Expected password");
    const auto pass = doc["password"].as<JsonString>();
    if (pass.size() > 64 || strlen(pass.c_str()) != pass.size() || (pass.size() && pass.size() < 8))
      return error(request, "Use an empty password to disable or 8–64 characters to enable");
    if (!storeAdmin(pass.c_str())) return error(request, "Could not store admin settings", "500 Internal Server Error");
    return json(request, String("{\"ok\":true}"));
  }
  if (isPut && !strcmp(path, "/api/settings/network")) {
    if (!doc["ssid"].is<const char *>() || !doc["hostname"].is<const char *>() ||
        !doc["timezone"].is<const char *>() || (!doc["password"].isUnbound() && !doc["password"].is<const char *>()))
      return error(request, "Expected SSID, hostname and time zone");
    for (const char *key : {"ssid", "password", "hostname", "timezone"}) {
      const auto field = doc[key].as<JsonString>();
      if (!field.isNull() && strlen(field.c_str()) != field.size()) return error(request, "Invalid text field");
    }
    if (!network::setProfile(doc["ssid"], doc["password"].as<const char *>(), doc["hostname"], doc["timezone"]))
      return error(request, "Invalid network profile or setup busy");
    return json(request, String("{\"accepted\":true}"), "202 Accepted");
  }

  std::unique_ptr<Job> work(new Job{Kind::action});
  uint8_t address;
  const char *part;
  if (!isPut && !strcmp(path, "/api/modules/update")) {
    if (!doc["image"].is<const char *>() || !catalog::validImageName(doc["image"]) ||
        (!doc["revert"].isUnbound() && !doc["revert"].is<bool>()) ||
        (!doc["addresses"].isUnbound() && !doc["addresses"].is<JsonArray>()))
      return error(request, "Expected an image name, and optionally addresses and revert");
    for (JsonVariantConst a : doc["addresses"].as<JsonArrayConst>())
      if (!a.is<uint8_t>() || !a.as<uint8_t>() || a.as<uint8_t>() > MAX_ADDR) return error(request, "Invalid address");
    work->kind = Kind::moduleUpdate;
  } else if (!isPut && !strcmp(path, "/api/modules/update-outdated")) {
    work->kind = Kind::moduleUpdateOutdated;
  } else if (moduleRoute(path, MAX_ADDR, address, part) && !isPut && !strcmp(part, "erase")) {
    if (!catalog::confirmsErase(doc["confirm"].as<const char *>(), address))
      return error(request, "Type the confirmation exactly, for example \"erase 3\"");
    if (!doc["uid"].isUnbound() && !doc["uid"].is<const char *>()) return error(request, "Expected uid as a string");
    work->kind = Kind::moduleErase;
    work->address = address;
    work->uid = doc["uid"] | "";
  } else if (moduleRoute(path, MAX_ADDR, address, part)) {
    work->address = address;
    if (isPut && !strcmp(part, "settings")) {
      int32_t values[K_COUNT]{};
      bool present[K_COUNT]{};
      if (!readSettings(doc.as<JsonObjectConst>(), values, present)) return error(request, "Invalid module settings");
      work->kind = Kind::saveSettings;
    } else if (!isPut && !strcmp(part, "forget")) {
      work->kind = Kind::forget;
    } else if (!isPut && !strcmp(part, "map")) {
      if (!doc["row"].is<uint16_t>() || !doc["column"].is<uint16_t>() || !doc["row"] || !doc["column"])
        return error(request, "Expected row and column (from 1)");
      if (!doc["uid"].isUnbound() && !doc["uid"].is<const char *>()) return error(request, "Expected uid as a string");
      work->kind = Kind::map;
      work->row = doc["row"];
      work->column = doc["column"];
      work->uid = doc["uid"] | "";
    } else if (!isPut) {
      work->action = parseAction(part);
      if (work->action == Action::scan || work->action == Action::homeAll || work->action == Action::place)
        work->action = Action::invalid;
      if (work->action == Action::flap) {
        if (!doc["flap"].is<uint8_t>() || doc["flap"].as<uint8_t>() >= 64) return error(request, "Invalid flap");
        work->flap = doc["flap"];
      }
    }
  } else if (!isPut && !strcmp(path, "/api/modules/scan")) {
    work->action = Action::scan;
  } else if (!isPut && !strcmp(path, "/api/modules/place")) {
    work->action = Action::place;
  } else if (!isPut && !strcmp(path, "/api/modules/home-all")) {
    work->action = Action::homeAll;
  } else if (isPut && !strcmp(path, "/api/board")) {
    if (body.length() > MAX_BOARD) return error(request, "Board file too large");
    work->kind = Kind::board;
  } else if (isPut && !strcmp(path, "/api/backup")) {
    work->kind = Kind::restore;
  } else if (app && (!strcmp(path, "/api/settings/app") || !strncmp(path, "/api/app/", 9))) {
    work->kind = Kind::app;
    work->path = !strcmp(path, "/api/settings/app") ? "settings" : path + 9;
    work->write = true;
  }
  if (work->kind == Kind::action && !busPowered()) return error(request, "Display off", "503 Service Unavailable");
  if (work->kind == Kind::action && work->action == Action::invalid) return error(request, "Not found", "404 Not Found");
  work->content = std::move(body);
  return queue(request, std::move(work));
}

esp_err_t handle(httpd_req_t *request) {
  if (!serving.load() || !network::up()) return error(request, "Controller is offline", "503 Service Unavailable");
  if (request->method == HTTP_GET) return readRoute(request);
  return writeRoute(request);
}

void closeEvent(httpd_req_t *&client) {
  const auto handle = client->handle;
  const auto socket = httpd_req_to_sockfd(client);
  httpd_req_async_handler_complete(client);
  httpd_sess_trigger_close(handle, socket);
  client = nullptr;
}

void stopServer() {
  serving.store(false);
  {
    std::lock_guard<std::mutex> lock(eventLock);
    for (auto &client : clients) if (client) closeEvent(client);
  }
  httpd_stop(server);
  server = nullptr;
  portBusy.store(false);
}

void startServer() {
  portBusy.store(true);
  if (!network::up()) { portBusy.store(false); return; }
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.stack_size = 8192;
  config.max_open_sockets = 7;
  config.recv_wait_timeout = 3;
  config.send_wait_timeout = 1;
  config.uri_match_fn = httpd_uri_match_wildcard;
  if (httpd_start(&server, &config) != ESP_OK) { portBusy.store(false); return; }
  for (const auto method : {HTTP_GET, HTTP_PUT, HTTP_POST}) {
    httpd_uri_t route{};
    route.uri = "/*";
    route.method = method;
    route.handler = handle;
    if (httpd_register_uri_handler(server, &route) != ESP_OK) { stopServer(); return; }
  }
  serving.store(true);
}

void runServer(void *) {
  uint32_t sent = 0;
  uint32_t lastStart = millis() - 1000;
  for (;;) {
    const bool online = network::up();
    if (online && !server && millis() - lastStart >= 1000) {
      lastStart = millis();
      loadAdmin();
      startServer();
    } else if (!online && server) stopServer();
    const uint32_t update = revision.load();
    if (server && sent != update) {
      sent = update;
      std::lock_guard<std::mutex> lock(eventLock);
      bool haveClient = false;
      for (const auto *client : clients) haveClient = haveClient || client;
      const auto snapshot = std::atomic_load(&sharedState);
      const auto board = std::atomic_load(&boardText);
      if (haveClient && snapshot && board) {
        const String data = "event: modules\ndata: " + modulesJson(*snapshot, *board) + "\n\n";
        for (auto &client : clients)
          if (client && httpd_resp_send_chunk(client, data.c_str(), data.length()) != ESP_OK) closeEvent(client);
      }
    }
    vTaskDelay(pdMS_TO_TICKS(100));
  }
}

const char *writeBoard(JsonVariantConst input) {
  DisplayModel validation;
  if (const auto why = validation.load(input, MAX_ADDR)) return why;
  if (measureJson(input) > MAX_BOARD) return "Board file too large";
  File file = LittleFS.open(BOARD_TEMP, "w");
  if (!file) return "Could not open temporary board file";
  const size_t written = serializeJson(input, file);
  file.close();
  if (written != measureJson(input) || !LittleFS.rename(BOARD_TEMP, BOARD_PATH)) {
    LittleFS.remove(BOARD_TEMP);
    return "Could not replace board.json";
  }
  refreshBoard();
  return nullptr;
}

// nullptr when no UID was given or that module answers at address now.
const char *sameModule(uint8_t address, const String &uid) {
  if (!uid.length()) return nullptr;
  Ping identity{};
  if (!sfctl::ping(address, identity)) return "No module answers at that address now; refresh the module list";
  char current[27];
  uidToText(identity, current);
  return strcasecmp(current, uid.c_str()) ? "A different module answers at that address now; refresh the module list"
                                          : nullptr;
}

uint8_t resolveUid(const char *uid) {
  ModuleUid parsed{};
  return parseUid(uid, parsed) ? addressForUid(parsed) : 0;
}

const char *restore(JsonDocument &doc, size_t &restored, bool &boardChanged) {
  if (!doc["schema"].is<int>() || doc["schema"].as<int>() != 1 ||
      !doc["modules"].is<JsonArray>() || !doc["map"].is<JsonArray>() ||
      !doc["board"].is<JsonObject>()) return "Unsupported backup file";

  uint8_t mapped[MAX_ADDR + 1]{};
  auto board = doc["board"].as<JsonObject>();
  if (const auto why = remapBoard(board, doc["map"].as<JsonArrayConst>(), MAX_ADDR, mapped, resolveUid)) return why;
  boardChanged = board.size() != 0;
  if (boardChanged) {
    DisplayModel validation;
    if (const auto why = validation.load(board, MAX_ADDR)) return why;
  }

  struct Change {
    uint8_t address;
    bool hadSettings;
    std::array<int32_t, K_COUNT> oldValues{};
    std::array<int32_t, K_COUNT> values{};
  };
  std::vector<Change> changes;
  bool seen[MAX_ADDR + 1]{};
  for (JsonObjectConst entry : doc["modules"].as<JsonArrayConst>()) {
    const unsigned old = entry["address"].as<unsigned>();
    if (!old || old > MAX_ADDR) return "Invalid saved settings address";
    const auto uid = entry["uid"].as<const char *>();
    const uint8_t address = uid ? resolveUid(uid) : mapped[old] ? mapped[old] : old;
    if (!address || !sfctl::module(address)->hasUid) return "A saved module UID is missing. Scan connected modules and retry.";
    if (seen[address]) return "Repeated saved settings address";
    seen[address] = true;
    Change change{};
    change.address = address;
    bool present[K_COUNT]{};
    if (entry["values"].size() != K_COUNT ||
        !readSettings(entry["values"].as<JsonObjectConst>(), change.values.data(), present, false))
      return "Invalid saved module settings";
    change.hadSettings = sfctl::getSaved(address, change.oldValues.data());
    changes.push_back(change);
  }

  const char *failure = nullptr;
  for (const auto &change : changes) {
    if (!sfctl::storeSettings(change.address, change.values.data())) {
      failure = "Could not write module settings";
      break;
    }
    ++restored;
  }
  if (!failure && boardChanged) failure = writeBoard(board);
  if (!failure) return nullptr;

  bool rolledBack = true;
  while (restored) {
    const auto &change = changes[--restored];
    const bool ok = change.hadSettings ? sfctl::storeSettings(change.address, change.oldValues.data()) :
                                         sfctl::forget(change.address);
    rolledBack = rolledBack && ok;
  }
  return rolledBack ? failure : "Restore failed and some settings could not be rolled back";
}

const char *takeAction(const Job &work, JsonObject result) {
  if (work.action == Action::scan) {
    result["found"] = sfctl::scan(MAX_ADDR);
    return nullptr;
  }
  if (work.action == Action::place) {
    result["found"] = sfctl::placeModules();
    return nullptr;
  }
  if (work.action == Action::homeAll) {
    if (!sfctl::restoreIfReset(ADDR_BCAST)) return "Saved module settings have not finished restoring";
    Frame response;
    if (!sfctl::request(ADDR_BCAST, C_HOME, response)) return "Could not send home command";
    for (int i = 1; i <= MAX_ADDR; ++i) sfctl::trackMotion(i);
    return nullptr;
  }
  const auto address = work.address;
  if (work.action != Action::stop && !sfctl::restoreIfReset(address)) return "Saved module settings are pending";
  Status status{};
  uint8_t command = C_IDENT;
  switch (work.action) {
    case Action::home: command = C_HOME; break;
    case Action::test: command = C_TEST; break;
    case Action::flap: command = C_FLAP; break;
    case Action::stop: command = C_STOP; break;
    default: break;
  }
  if (command == C_FLAP) {
    int32_t cfg[K_COUNT];
    if (!sfctl::getCfg(address, cfg)) return "No module reply";
    if (work.flap >= cfg[K_FLAPS]) return "Flap is outside this drum";
  }
  const bool flap = command == C_FLAP;
  if (!sfctl::getStatus(address, status, command, flap ? &work.flap : nullptr, flap ? 1 : 0))
    return "No module reply";
  if (work.action == Action::flap && status.stop == R_NOTHOMED) return "Home the module first";
  return nullptr;
}

const char *settingsJob(const Job &work, JsonObject result) {
  int32_t current[K_COUNT];
  const bool ready = sfctl::restoreIfReset(work.address);
  if (!ready && work.kind == Kind::saveSettings) return "Saved module settings are pending";
  const bool online = ready && sfctl::getCfg(work.address, current);
  const bool saved = !online && sfctl::getSaved(work.address, current);
  if (!online && !saved) memcpy(current, KEY_DEFAULTS, sizeof current);
  if (work.kind == Kind::readSettings) {
    result["source"] = online ? "module" : saved ? "saved" : "defaults";
    addSettings(result["values"].to<JsonObject>(), current);
    auto definitions = result["keys"].to<JsonArray>();
    for (int i = 0; i < K_COUNT; ++i) {
      auto key = definitions.add<JsonObject>();
      key["name"] = KEY_NAMES[i];
      key["help"] = KEY_HELP[i];
      key["default"] = KEY_DEFAULTS[i];
    }
    return nullptr;
  }

  JsonDocument input;
  deserializeJson(input, work.content);
  bool present[K_COUNT]{};
  int32_t wanted[K_COUNT];
  memcpy(wanted, current, sizeof wanted);
  if (!readSettings(input.as<JsonObjectConst>(), wanted, present)) return "Invalid module settings";
  if (wanted[K_REST] >= wanted[K_FLAPS]) return "Rest flap is outside the drum";
  if (!online) return sfctl::storeSettings(work.address, wanted) ? nullptr : "Could not store module settings";

  for (int i = 0; i < K_COUNT; ++i) {
    if (!present[i] || sfctl::setKey(work.address, i, wanted[i])) continue;
    for (int j = 0; j <= i; ++j) if (present[j]) sfctl::setKey(work.address, j, current[j]);
    return "A setting did not reach the module";
  }
  if (sfctl::storeSettings(work.address, wanted)) return nullptr;
  for (int i = 0; i < K_COUNT; ++i) if (present[i]) sfctl::setKey(work.address, i, current[i]);
  return "Could not store module settings";
}

bool execute(Job &work) {
  JsonDocument result, input;
  auto out = result.to<JsonObject>();
  const char *failure = nullptr;
  bool changesDisplay = false;
  switch (work.kind) {
    case Kind::action:
      failure = takeAction(work, out);
      changesDisplay = work.action != Action::scan;
      break;
    case Kind::readSettings:
    case Kind::saveSettings:
      failure = settingsJob(work, out);
      changesDisplay = work.kind == Kind::saveSettings;
      break;
    case Kind::forget:
      if (!sfctl::forget(work.address)) failure = "Could not forget saved settings";
      break;
    case Kind::map:
      if (work.uid.length()) {   // find that module where it is now; addresses may have changed since the page showed it
        const uint8_t current = resolveUid(work.uid.c_str());
        failure = current ? mapModule(current, work.row, work.column, work.uid.c_str())
                          : "That module is not on the bus now; refresh the module list";
      } else {
        failure = mapModule(work.address, work.row, work.column);
      }
      if (!failure) out["restartRequired"] = true;
      break;
    case Kind::board:
      deserializeJson(input, work.content);
      failure = writeBoard(input.as<JsonVariantConst>());
      if (!failure) out["restartRequired"] = true;
      break;
    case Kind::restore: {
      deserializeJson(input, work.content);
      size_t restored = 0;
      bool boardChanged = false;
      failure = restore(input, restored, boardChanged);
      if (!failure) {
        out["restored"] = restored;
        out["restartRequired"] = boardChanged;
      }
      break;
    }
    case Kind::moduleUpdate: {
      deserializeJson(input, work.content);
      const char *image = input["image"];
      const bool revert = input["revert"] | false;
      size_t queued = 0;
      if (input["addresses"].is<JsonArray>()) {
        for (JsonVariantConst a : input["addresses"].as<JsonArrayConst>()) {
          if ((failure = modulefw::queue(image, a.as<uint8_t>(), revert))) break;
          ++queued;
        }
      } else if (!(failure = modulefw::queue(image, ADDR_BCAST, revert))) {
        queued = 1;
      }
      out["queued"] = queued;
      break;
    }
    case Kind::moduleUpdateOutdated: {
      size_t count = 0;
      failure = modulefw::queueOutdated(count);
      out["modules"] = count;
      break;
    }
    case Kind::moduleErase:
      if (const auto *target = sfctl::module(work.address); target && target->moving) {
        failure = "The module is moving; stop it before erasing";
        break;
      }
      failure = sameModule(work.address, work.uid);   // placement may have given the address to another module
      if (!failure) failure = modulefw::erase(work.address);
      break;
    case Kind::app:
      if (work.content.length()) deserializeJson(input, work.content);
      if (!app->webRequest(work.path.c_str(), work.write, input.as<JsonObjectConst>(), out["data"].to<JsonObject>()))
        failure = "Unknown app route or invalid settings";
      break;
  }
  out["ok"] = !failure;
  if (failure) out["error"] = failure;
  complete(work.id, result);
  return changesDisplay;
}

}  // namespace

bool begin(App *application) {
  app = application;
  LittleFS.begin(false);
  refreshBoard();
  jobs = xQueueCreate(4, sizeof(Job *));
  if (!jobs) return false;
  if (xTaskCreate(runServer, "sfweb", 6144, nullptr, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  vQueueDelete(jobs);
  jobs = nullptr;
  return false;
}

const char *mapModule(uint8_t address, uint16_t row, uint16_t column, const char *expectedUid) {
  Ping identity{};
  if (!sfctl::ping(address, identity)) return "No module answers at that address now; refresh the module list";
  char uid[27];
  uidToText(identity, uid);
  if (expectedUid && strcasecmp(uid, expectedUid)) return "A different module answers at that address now; refresh the module list";
  JsonDocument board;
  const auto cached = std::atomic_load(&boardText);
  if (!cached || deserializeJson(board, *cached)) return "Create board.json first";
  auto cells = board["cells"].as<JsonArray>();
  JsonObject target;
  for (JsonObject cell : cells)
    if (cell["row"] == row && cell["column"] == column) target = cell;
  if (target.isNull()) return "No cell at that row and column";
  for (JsonObject cell : cells)
    if (cell["uid"] == uid) cell.remove("uid");
  target["uid"] = String(uid);
  return writeBoard(board.as<JsonVariantConst>());
}

bool occupiesHttpPort() { return portBusy.load(); }

void notifyModules() { ++revision; }

bool serviceConsole() {
  if (!jobs) return false;
  static uint32_t last = 0;
  Job *raw = nullptr;
  bool changed = false;
  if (xQueueReceive(jobs, &raw, 0) == pdTRUE) {
    std::unique_ptr<Job> work(raw);
    changed = execute(*work);
  }
  const uint32_t now = millis();
  if (now - last >= 1000) {
    last = now;
    publish();
  }
  const uint32_t restart = restartAt.load();
  // A module update queued after the request would be cut short (its application slot already erased): wait for it.
  if (restart && int32_t(now - restart) >= 0 && !modulefw::busy()) ESP.restart();
  return changed;
}

}  // namespace web
}  // namespace sfctl
