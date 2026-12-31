#include "sfctl_network.h"
#include "board_services.h"

#include <Arduino.h>
#include <DNSServer.h>
#include <ESPmDNS.h>
#include <Preferences.h>
#include <WebServer.h>
#include <WiFi.h>
#include <atomic>
#include <esp_mac.h>
#include <esp_sntp.h>
#include <esp_wifi.h>
#include <freertos/queue.h>
#include <freertos/semphr.h>

#include "sfctl.h"
#include "web.h"

// Arduino WebServer's verbose parser logs POST arguments before the request handler runs.
#if ARDUHAL_LOG_LEVEL >= ARDUHAL_LOG_LEVEL_VERBOSE
#error "Verbose Arduino core logging exposes Wi-Fi setup form values"
#endif

namespace sfctl {
namespace network {
namespace {

constexpr char SETTINGS_NS[] = "sfnet";
constexpr char RADIO_OFF_KEY[] = "radio_off";  // u8, 1 = never start the radio
constexpr char DEFAULT_TZ[] = "GMT0BST,M3.5.0/1,M10.5.0";
constexpr uint8_t SETTINGS_VERSION = 1;

struct Settings {
  uint8_t version;
  char ssid[33];
  char password[65];
  char hostname[64];
  char timezone[96];
};

enum class RequestType : uint8_t { credentials, forget, setup };
struct Request {
  RequestType type;
  uint32_t token;
  char ssid[33];
  char password[65];
  char hostname[64];
  char timezone[96];
  bool preservePassword;
};

QueueHandle_t requests = nullptr;
SemaphoreHandle_t snapshotLock = nullptr;
std::atomic<NetworkState> state{NetworkState::offline};
std::atomic<bool> clockSynced{false};
portMUX_TYPE clockLock = portMUX_INITIALIZER_UNLOCKED;
ClockReading clockSnapshot{};
Status snapshot{};
ScanItem scanned[MAX_SCAN_ITEMS]{};
size_t scannedCount = 0;
bool scanReady = false;
uint32_t publishedScan = 0;
std::atomic<uint32_t> requestedScan{0};
std::atomic<bool> provisioning{false};
bool radioDisabled = false;  // set once in begin(), before the service task starts

bool claimProvisioning() {
  bool expected = false;
  return provisioning.compare_exchange_strong(expected, true);
}
std::atomic<uint32_t> nextToken{0};
int ledPin = -1, setupPin = -1;
bool ledActiveLow = false, ledPwm = false, heldAtBoot = false;
bool setupResetEnabled = true;
// GPIO0, the BOOT button: held through reset it starts the chip's ROM loader, so it only works after start-up. It opens
// the hotspot and keeps the saved network, because a serial terminal on a dev board's UART port can also pull it low.
bool bootButton = false, bootHeld = false;
constexpr uint32_t BOOT_HOLD_MS = 5000;

void timeSynced(struct timeval *) { clockSynced.store(true); }

bool validHostname(const char *name) {
  const size_t length = strlen(name);
  if (!length || length > 63 || name[0] == '-' || name[length - 1] == '-') return false;
  for (const unsigned char *c = reinterpret_cast<const unsigned char *>(name); *c; ++c)
    if (!(isalnum(*c) || *c == '-')) return false;
  return true;
}

bool validTimezone(const char *tz) {
  if (!*tz) return false;
  for (const unsigned char *c = reinterpret_cast<const unsigned char *>(tz); *c; ++c)
    if (!(isalnum(*c) || strchr(",+-:<>./", *c))) return false;
  return true;
}

bool validCredentials(const char *ssid, const char *password) {
  const size_t len = strlen(password);
  if (!*ssid || strlen(ssid) > 32 || (len && len < 8) || len > 64) return false;
  if (len == 64) {
    for (size_t i = 0; i < len; ++i) if (!isxdigit(static_cast<unsigned char>(password[i]))) return false;
  }
  return true;
}

void appendEscaped(String &html, const char *text) {
  for (; *text; ++text) {
    switch (*text) {
      case '&': html += F("&amp;"); break;
      case '<': html += F("&lt;"); break;
      case '>': html += F("&gt;"); break;
      case '"': html += F("&quot;"); break;
      case '\'': html += F("&#39;"); break;
      default: html += *text;
    }
  }
}

// Every page of the setup hotspot starts with this. It has no internet and no other files: one black page,
// in the look of the controller's own web page.
constexpr char PORTAL_HEAD[] PROGMEM =
    "<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width'>"
    "<title>Split-flap setup</title><style>"
    ":root{color-scheme:dark;background:#000;color:#d6d6d6;font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}"
    "body{max-width:30rem;margin:0 auto;padding:1.5rem 1rem 3rem}"
    "h1{margin:0 0 1.2rem;color:#fff;font-size:1.7rem;line-height:1.1;letter-spacing:-.02em}"
    "form{padding:1.2rem;border-radius:4px;background:#161616}form+form{padding:1rem 0;background:none}p{margin:0 0 1.1rem}"
    "label{display:block;color:#fff;font-weight:600}"
    "input{display:block;width:100%;margin-top:.35rem;padding:.6rem .7rem;border:1px solid #5a5a5a;border-radius:4px;"
    "background:#000;color:#fff;font:inherit}"
    "button{padding:.55rem 1rem;border:1px solid #fff;border-radius:4px;background:#fff;color:#000;font:inherit;font-weight:600}"
    "form+form button{border-color:#5a5a5a;background:none;color:#fff}"
    ":focus-visible{outline:2px solid #7d9cc9;outline-offset:2px}"
    ".note{padding:.7rem 1rem;border-radius:4px;background:#e2b754;color:#0a0a0a;font-weight:600}</style>"
    "<h1>Split-flap setup</h1>";

class Service {
 public:
  void run();

 private:
  void load();
  bool save(const Settings &config);
  void clear();
  void publish();
  void publishClock();
  void portal();
  void closePortal();
  bool onPortalInterface();
  void showPortal();
  void submitPortal();
  void redirectPortal();
  void startJoin(const Settings &config);
  void connected();
  void offline();
  void request(const Request &input);
  void tick();
  void serviceScan();

  Settings active{}, candidate{};
  char deviceName[16]{};
  WebServer server{80};
  DNSServer dns;

  NetworkPolicy policy;
  SetupHold setupHold{heldAtBoot || bootHeld, setupResetEnabled, bootButton ? BOOT_HOLD_MS : 10000};
  Provision provision = Provision::idle;
  uint32_t joinedAt = 0, portalRetryAt = 0, portalUsedAt = 0, token = 0;
  bool joining = false, serving = false, online = false, portalRetryPending = false;
  bool pending = false, rebootOnSave = false, forcedPortal = heldAtBoot;
  bool scanRequested = true, scanning = false;
  uint32_t activeScan = 0;
  time_t lastClockEpoch = 0;
};

void Service::load() {
  uint8_t mac[6]{};
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  snprintf(deviceName, sizeof deviceName, "split-flap-%02x%02x", mac[4], mac[5]);
  active.version = SETTINGS_VERSION;
  strlcpy(active.hostname, deviceName, sizeof active.hostname);
  strlcpy(active.timezone, DEFAULT_TZ, sizeof active.timezone);

  Preferences prefs;
  Settings saved{};
  if (!prefs.begin(SETTINGS_NS, true)) return;
  if (prefs.getBytesLength("profile") == sizeof saved && prefs.getBytes("profile", &saved, sizeof saved) == sizeof saved &&
      saved.version == SETTINGS_VERSION && !saved.ssid[32] && !saved.password[64] && !saved.hostname[63] &&
      !saved.timezone[95] && validCredentials(saved.ssid, saved.password) &&
      validHostname(saved.hostname) && validTimezone(saved.timezone)) active = saved;
}

bool Service::save(const Settings &config) {
  Preferences prefs;
  return prefs.begin(SETTINGS_NS, false) && prefs.putBytes("profile", &config, sizeof config) == sizeof config;
}

void Service::publish() {
  Status current{};
  current.state = online ? NetworkState::online : serving ? NetworkState::setup :
                  (joining || (active.ssid[0] && !radioDisabled)) ? NetworkState::connecting : NetworkState::offline;
  current.provision = provision;
  current.token = token;
  current.ip = online ? uint32_t(WiFi.localIP()) : serving ? uint32_t(WiFi.softAPIP()) : 0;
  current.rssi = online ? WiFi.RSSI() : 0;
  strlcpy(current.hostname, active.hostname, sizeof current.hostname);
  strlcpy(current.ssid, active.ssid, sizeof current.ssid);
  strlcpy(current.timezone, active.timezone, sizeof current.timezone);
  state.store(current.state);
  if (xSemaphoreTake(snapshotLock, 0) == pdTRUE) {
    snapshot = current;
    xSemaphoreGive(snapshotLock);
  }
}

void Service::publishClock() {
  if (!clockSynced.load()) return;
  const time_t epoch = time(nullptr);
  if (epoch == lastClockEpoch) return;
  ClockReading value{true, epoch, {}};
  if (!localtime_r(&epoch, &value.local)) return;
  lastClockEpoch = epoch;
  portENTER_CRITICAL(&clockLock);
  clockSnapshot = value;
  portEXIT_CRITICAL(&clockLock);
}

bool Service::onPortalInterface() {
  if (server.client().localIP() == WiFi.softAPIP()) return true;
  server.send(403);
  return false;
}

void Service::showPortal() {
  if (!onPortalInterface()) return;
  portalUsedAt = millis();
  String html(FPSTR(PORTAL_HEAD));
  if (provision == Provision::failed) html += F("<p class=note>Could not join or save that network. Check the settings and try again.</p>");
  if (pending) html += F("<p class=note>Trying the network. The controller will restart if the settings are saved.</p>");
  html += F("<form method=post action=/save><p><label>Network <input name=ssid list=networks maxlength=32 required></label>"
            "<datalist id=networks>");
  const int count = WiFi.scanComplete();
  for (int i = 0; i < count && i < 24; ++i) {
    const auto ssid = WiFi.SSID(i);
    if (!ssid.length()) continue;
    html += F("<option value=\"");
    appendEscaped(html, ssid.c_str());
    html += F("\"></option>");
  }
  html += F("</datalist></p><p><label>Password <input type=password name=password maxlength=64 "
            "autocomplete=new-password></label></p><p><label>Hostname <input name=hostname maxlength=63 required value=\"");
  appendEscaped(html, active.hostname);
  html += F("\"></label></p><p><label>POSIX time zone <input name=timezone maxlength=95 required value=\"");
  appendEscaped(html, active.timezone);
  html += F("\"></label></p><button>Save and connect</button></form>"
            "<form method=post action=/scan><p><button>Scan again</button></p></form>");
  server.sendHeader(F("Cache-Control"), F("no-store"));
  server.send(200, "text/html; charset=utf-8", html);
}

void Service::submitPortal() {
  if (!onPortalInterface()) return;
  portalUsedAt = millis();

  const auto ssid = server.arg("ssid");
  const auto password = server.arg("password");
  const auto hostname = server.arg("hostname");
  const auto timezone = server.arg("timezone");
  if (strlen(ssid.c_str()) != ssid.length() || strlen(password.c_str()) != password.length() ||
      strlen(hostname.c_str()) != hostname.length() || strlen(timezone.c_str()) != timezone.length() ||
      !validCredentials(ssid.c_str(), password.c_str()) || !validHostname(hostname.c_str()) ||
      timezone.length() >= sizeof candidate.timezone || !validTimezone(timezone.c_str())) {
    server.send(400, "text/plain", "Check the network name, password, hostname and time zone.");
    return;
  }
  if (!claimProvisioning()) { server.send(409, "text/plain", "A connection attempt is in progress."); return; }
  candidate = active;
  strlcpy(candidate.ssid, ssid.c_str(), sizeof candidate.ssid);
  strlcpy(candidate.password, password.c_str(), sizeof candidate.password);
  strlcpy(candidate.hostname, hostname.c_str(), sizeof candidate.hostname);
  strlcpy(candidate.timezone, timezone.c_str(), sizeof candidate.timezone);
  token = 0;
  pending = rebootOnSave = true;
  provision = Provision::joining;
  server.send(200, "text/html; charset=utf-8", String(FPSTR(PORTAL_HEAD)) +
              F("<meta http-equiv=refresh content='3;url=/'><p>Trying the network. The controller restarts after saving.</p>"));
  startJoin(candidate);
}

void Service::redirectPortal() {
  if (!onPortalInterface()) return;
  server.sendHeader(F("Location"), "http://" + WiFi.softAPIP().toString() + "/");
  server.send(302);
}

void Service::portal() {
  if (serving) return;
  // Let the station server release port 80 before bringing up the captive portal.
  state.store(NetworkState::offline);
  if (web::occupiesHttpPort()) {
    portalRetryAt = millis() + 200;
    portalRetryPending = true;
    return;
  }
  WiFi.mode(WIFI_AP_STA);
  if (!WiFi.softAP(deviceName)) {
    portalRetryAt = millis() + 1000;
    portalRetryPending = true;
    return;
  }
  portalRetryPending = false;
  dns.start(53, "*", WiFi.softAPIP());
  server.begin();
  serving = true;
  portalUsedAt = millis();
  scanRequested = true;
}

void Service::closePortal() {
  if (!serving) return;
  dns.stop();
  server.stop();
  WiFi.softAPdisconnect(false);
  WiFi.mode(WIFI_STA);
  serving = false;
}

void Service::startJoin(const Settings &config) {
  offline();
  if (scanning) {
    esp_wifi_scan_stop();
    WiFi.scanDelete();
    scanning = false;
    scanRequested = true;
  }
  WiFi.disconnect();
  WiFi.setHostname(config.hostname);
#if ESP_ARDUINO_VERSION_MAJOR >= 3
  WiFi.STA.setHostname(config.hostname);
#endif
  WiFi.begin(config.ssid, config.password);
  joining = true;
  joinedAt = millis();
}

void Service::connected() {
  joining = false;
  if (pending) {
    if (!save(candidate)) {
      provision = Provision::failed;
      pending = rebootOnSave = false;
      provisioning.store(false);
      candidate = {};
      WiFi.disconnect();
      policy.failed(millis());
      return;
    }
    active = candidate;
    candidate = {};
    pending = forcedPortal = false;
    provision = Provision::saved;
    provisioning.store(false);
    if (rebootOnSave) { ESP.restart(); return; }
  }
  closePortal();
  if (MDNS.begin(active.hostname)) MDNS.addService("http", "tcp", 80);
  sntp_set_time_sync_notification_cb(timeSynced);
  configTzTime(active.timezone, "pool.ntp.org", "time.cloudflare.com");
  lastClockEpoch = 0;
  online = true;
  policy.reset(millis());
}

void Service::offline() {
  if (!online) return;
  MDNS.end();
  online = false;
  policy.reset(millis());
}

void Service::clear() {
  Preferences prefs;
  if (!(prefs.begin(SETTINGS_NS, false) && (prefs.remove("profile") || !prefs.isKey("profile")))) {
    provision = Provision::failed;
    if (!pending) provisioning.store(false);
    return;
  }
  offline();
  WiFi.disconnect();
  active = {};
  active.version = SETTINGS_VERSION;
  strlcpy(active.hostname, deviceName, sizeof active.hostname);
  strlcpy(active.timezone, DEFAULT_TZ, sizeof active.timezone);
  candidate = {};
  pending = joining = rebootOnSave = false;
  provisioning.store(false);
  provision = Provision::idle;
  token = 0;
  forcedPortal = true;
  policy.reset(millis());
  portal();
}

void Service::request(const Request &input) {
  if (input.type == RequestType::forget) { clear(); return; }
  if (input.type == RequestType::setup) {
    offline();
    WiFi.disconnect();
    pending = joining = rebootOnSave = false;
    provision = Provision::idle;
    provisioning.store(false);
    forcedPortal = true;
    portal();
    return;
  }
  token = input.token;
  candidate = active;
  if (input.preservePassword && strcmp(input.ssid, active.ssid)) {
    provision = Provision::failed;
    provisioning.store(false);
    return;
  }
  strlcpy(candidate.ssid, input.ssid, sizeof candidate.ssid);
  if (!input.preservePassword) strlcpy(candidate.password, input.password, sizeof candidate.password);
  if (input.hostname[0]) strlcpy(candidate.hostname, input.hostname, sizeof candidate.hostname);
  if (input.timezone[0]) strlcpy(candidate.timezone, input.timezone, sizeof candidate.timezone);
  provision = Provision::joining;
  pending = true;
  rebootOnSave = false;
  startJoin(candidate);
}

void Service::tick() {
  const uint32_t now = millis();
  if (setupPin >= 0 && setupHold.update(now, digitalRead(setupPin) == LOW)) {
    if (bootButton) request({RequestType::setup});
    else clear();
  }
  if (joining) {
    if (WiFi.status() == WL_CONNECTED && uint32_t(WiFi.localIP()) != 0) connected();
    else if (now - joinedAt >= NetworkPolicy::JOIN_TIMEOUT_MS) {
      joining = false;
      WiFi.disconnect();
      policy.failed(now);
      if (pending) {
        pending = rebootOnSave = false;
        provisioning.store(false);
        candidate = {};
        provision = Provision::failed;
        if (!active.ssid[0]) forcedPortal = true;
      }
    }
  }
  if (online && WiFi.status() != WL_CONNECTED) offline();
  const uint32_t scheduleAt = millis();
  const bool savedNetwork = active.ssid[0] != 0;
  // A hotspot opened by hand beside a saved network: closed again once its page has gone unused, and the
  // saved network is retried from the next tick.
  if (serving && forcedPortal && !pending && NetworkPolicy::portalIdle(scheduleAt, portalUsedAt, savedNetwork)) {
    forcedPortal = false;
    closePortal();
    policy.reset(scheduleAt);
  }
  if (!online && !joining && (!portalRetryPending || int32_t(scheduleAt - portalRetryAt) >= 0) &&
      NetworkPolicy::portalWanted(forcedPortal, savedNetwork)) portal();
  serviceScan();
  if (!online && !joining && !forcedPortal && active.ssid[0] && policy.retryDue(scheduleAt) && !scanning)
    startJoin(active);
}

void Service::serviceScan() {
  const uint32_t desiredScan = requestedScan.load();
  if (desiredScan != activeScan) scanRequested = true;
  if (joining) return;
  if (!scanning && scanRequested) {
    WiFi.scanDelete();
    WiFi.scanNetworks(true);
    scanning = true;
    activeScan = desiredScan;
    scanRequested = false;
  }
  if (!scanning) return;
  const int results = WiFi.scanComplete();
  if (results == WIFI_SCAN_RUNNING || xSemaphoreTake(snapshotLock, 0) != pdTRUE) return;
  scannedCount = 0;
  for (int i = 0; i < results && scannedCount < MAX_SCAN_ITEMS; ++i) {
    const auto ssid = WiFi.SSID(i);
    if (!ssid.length()) continue;
    bool duplicate = false;
    for (size_t j = 0; j < scannedCount; ++j) if (ssid == scanned[j].ssid) duplicate = true;
    if (duplicate) continue;
    auto &entry = scanned[scannedCount++];
    strlcpy(entry.ssid, ssid.c_str(), sizeof entry.ssid);
    entry.rssi = WiFi.RSSI(i);
    entry.secured = WiFi.encryptionType(i) != WIFI_AUTH_OPEN;
  }
  scanReady = true;
  publishedScan = activeScan;
  scanning = false;
  xSemaphoreGive(snapshotLock);
}

void Service::run() {
  load();
  if (radioDisabled) {
    // No Wi-Fi, hotspot or scan: the radio and its PHY calibration never start.
    for (;;) {
      publish();
      if (bootButton && setupHold.update(millis(), digitalRead(setupPin) == LOW) && setRadio(true)) ESP.restart();
      vTaskDelay(pdMS_TO_TICKS(500));
    }
  }
  server.on("/", HTTP_GET, [this] { showPortal(); });
  server.on("/save", HTTP_POST, [this] { submitPortal(); });
  server.on("/scan", HTTP_POST, [this] {
    if (!onPortalInterface()) return;
    portalUsedAt = millis();
    scanRequested = true;
    redirectPortal();
  });
  server.onNotFound([this] { redirectPortal(); });

  WiFi.persistent(false);
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(false);
  policy.reset(millis());
  for (;;) {
    Request input{};
    if (xQueueReceive(requests, &input, 0) == pdTRUE) request(input);
    tick();
    if (serving) {
      dns.processNextRequest();
      server.handleClient();
    }
    publish();
    publishClock();
    vTaskDelay(pdMS_TO_TICKS(20));
  }
}

void runService(void *) {
  static Service service;
  service.run();
}

}  // namespace

bool begin(const Pins &pins) {
  ledPin = pins.statusLed;
  ledActiveLow = pins.statusLedActiveLow;
  setupPin = pins.setupNext;
  // The carrier wires SETUP and panel NEXT together. Reserve that input for boot setup and navigation.
  setupResetEnabled = pins.panelDo < 0;
  if (ledPin >= 0) {
    pinMode(ledPin, OUTPUT);
    digitalWrite(ledPin, ledActiveLow ? HIGH : LOW);
    ledPwm = ledcAttach(ledPin, 1000, 8);
    if (ledPwm) ledcWrite(ledPin, ledActiveLow ? 255 : 0);
  }
  if (setupPin >= 0) {
    pinMode(setupPin, INPUT_PULLUP);
    bootButton = setupPin == 0;
    const bool held = digitalRead(setupPin) == LOW;
    (bootButton ? bootHeld : heldAtBoot) = held;
  }
#ifdef SFCTL_RADIO_OFF
  radioDisabled = true;  // fixed at build time: no NVS read, no SETUP override
#else
  {
    Preferences prefs;
    radioDisabled = prefs.begin(SETTINGS_NS, true) && prefs.getUChar(RADIO_OFF_KEY, 0) == 1;
  }
  // Holding SETUP at power-up turns the radio back on and opens the setup hotspot.
  if (radioDisabled && heldAtBoot) radioDisabled = !setRadio(true);
#endif
  requests = xQueueCreate(1, sizeof(Request));
  snapshotLock = xSemaphoreCreateMutex();
  if (requests && snapshotLock &&
      xTaskCreate(runService, "sfnet", 8192, nullptr, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  if (requests) vQueueDelete(requests);
  if (snapshotLock) vSemaphoreDelete(snapshotLock);
  requests = nullptr;
  snapshotLock = nullptr;
  return false;
}

bool up() { return state.load() == NetworkState::online; }

bool radioOff() { return radioDisabled; }

bool setRadio(bool on) {
#ifdef SFCTL_RADIO_OFF
  (void)on;
  return false;
#else
  Preferences prefs;
  if (!prefs.begin(SETTINGS_NS, false)) return false;
  if (on) return prefs.remove(RADIO_OFF_KEY) || !prefs.isKey(RADIO_OFF_KEY);
  return prefs.putUChar(RADIO_OFF_KEY, 1) == 1;
#endif
}

ClockReading clock() {
  portENTER_CRITICAL(&clockLock);
  const ClockReading value = clockSnapshot;
  portEXIT_CRITICAL(&clockLock);
  return value;
}

void tickLed(uint32_t now, bool busUp) {
  if (ledPin < 0) return;
  const uint8_t duty = statusLight(state.load(), busUp, now) ? carrier::statusLedDuty() : 0;
  if (ledPwm) ledcWrite(ledPin, ledActiveLow ? 255 - duty : duty);
  else digitalWrite(ledPin, bool(duty) != ledActiveLow);
}

Status status() {
  Status value{};
  if (snapshotLock && xSemaphoreTake(snapshotLock, portMAX_DELAY) == pdTRUE) {
    value = snapshot;
    xSemaphoreGive(snapshotLock);
  }
  return value;
}

uint32_t setCredentials(const char *ssid, const char *password) {
  if (!requests || radioDisabled || !validCredentials(ssid, password) || !claimProvisioning()) return 0;
  Request input{};
  input.type = RequestType::credentials;
  do { input.token = ++nextToken; } while (!input.token);
  strlcpy(input.ssid, ssid, sizeof input.ssid);
  strlcpy(input.password, password, sizeof input.password);
  if (xQueueSend(requests, &input, 0) == pdTRUE) return input.token;
  provisioning.store(false);
  return 0;
}

static bool requestSetup(RequestType type) {
  const Request input{type};
  if (!requests || radioDisabled || !claimProvisioning()) return false;
  if (xQueueSend(requests, &input, 0) == pdTRUE) return true;
  provisioning.store(false);
  return false;
}

bool startSetup() { return requestSetup(RequestType::setup); }
bool forget() { return requestSetup(RequestType::forget); }

bool setProfile(const char *ssid, const char *password, const char *hostname, const char *timezone) {
  Request input{};
  if (!requests || radioDisabled || !validCredentials(ssid, password ? password : "") ||
      !validHostname(hostname) || strlen(timezone) >= sizeof input.timezone || !validTimezone(timezone) ||
      (!password && strcmp(ssid, status().ssid)) || !claimProvisioning()) return false;
  input.type = RequestType::credentials;
  input.preservePassword = !password;
  strlcpy(input.ssid, ssid, sizeof input.ssid);
  if (password) strlcpy(input.password, password, sizeof input.password);
  strlcpy(input.hostname, hostname, sizeof input.hostname);
  strlcpy(input.timezone, timezone, sizeof input.timezone);
  if (xQueueSend(requests, &input, 0) == pdTRUE) return true;
  provisioning.store(false);
  return false;
}

uint32_t requestScan() { return ++requestedScan; }

bool scanResults(uint32_t scan, ScanItem *items, size_t &count) {
  if (!snapshotLock || xSemaphoreTake(snapshotLock, 0) != pdTRUE) return false;
  const bool ready = scanReady && int32_t(publishedScan - scan) >= 0;
  if (ready) {
    count = scannedCount;
    memcpy(items, scanned, count * sizeof(ScanItem));
  }
  xSemaphoreGive(snapshotLock);
  return ready;
}

}  // namespace network
}  // namespace sfctl
