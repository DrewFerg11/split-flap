#include "ha.h"
#include "console_io.h"
#include "module_fw.h"
#include "board_services.h"

#include <Arduino.h>
#include <Preferences.h>
#include <esp_idf_version.h>
#include <esp_crt_bundle.h>
#include <esp_mac.h>
#include <freertos/queue.h>
#include <mqtt_client.h>
#include <atomic>
#include <cmath>
#include <cstring>
#include <memory>
#include <mutex>
#include <vector>

#include "runtime.h"
#include "ota.h"
#include "version.h"

namespace sfctl::ha {
namespace {

constexpr size_t MAX_COMMAND = 4096;
constexpr size_t MAX_ENTITIES = 40;

struct Entity {
  Type type;
  std::string id, name;
  Entities::Getter get;
  Entities::Setter set;
  JsonDocument options;
  std::string lastState;
  bool published = false;
  Entities::OptionsGetter optionsGet;   // dynamic select choices
  bool rediscover = false;              // options changed: publish its discovery again
};
struct Profile {
  char host[128] = "";
  char user[64] = "";
  char password[128] = "";
  char name[64] = "Split-flap display";
  uint16_t port = 1883;
  bool tls = false;
};
struct Command { std::string id, value; };
struct Publication { std::string topic, value; };
std::vector<Entity> registry;
Device device;
std::string base, availability;
Profile profile;
std::mutex profileLock;
unsigned revision = 0;
std::atomic<bool> online{false}, refresh{true};
QueueHandle_t commands, display, publications;
esp_mqtt_client_handle_t client = nullptr;
uint32_t lastSnapshot = 0;
bool detailsPublished = false;
std::string errorDetails = "[]", versions = "[]", mode = "idle";
unsigned found = 0, errors = 0, outdatedCount = 0, timeoutRate = 0;
size_t appFirst = SIZE_MAX;            // registry index of the first entity an App registered
std::mutex valuesLock;
std::vector<std::string> values;       // each entity's getter, read on the console task for the web page

bool writable(const Entity &entity) {
  return entity.set || entity.type == Type::button || entity.id == "pause" || entity.id == "text";
}

void refreshValues() {
  std::vector<std::string> next(registry.size());
  std::vector<std::vector<std::string>> choices(registry.size());
  for (size_t i = 0; i < registry.size(); ++i) {
    if (registry[i].get && registry[i].type != Type::update) next[i] = registry[i].get();
    if (registry[i].optionsGet) choices[i] = registry[i].optionsGet();
  }
  std::lock_guard<std::mutex> guard(valuesLock);   // controls() and command() read options under it
  values.swap(next);
  for (size_t i = 0; i < registry.size(); ++i) {
    auto &entity = registry[i];
    if (!entity.optionsGet || choices[i].empty()) continue;
    auto current = entity.options["options"].as<JsonArrayConst>();
    bool same = current.size() == choices[i].size();
    for (size_t k = 0; same && k < choices[i].size(); ++k) same = choices[i][k] == (current[k] | "");
    if (same) continue;
    auto list = entity.options["options"].to<JsonArray>();
    for (const auto &choice : choices[i]) list.add(choice);
    entity.rediscover = true;
  }
}

template<typename Item>
bool enqueue(QueueHandle_t queue, Item *item) {
  if (queue && xQueueSend(queue, &item, 0) == pdTRUE) return true;
  delete item;
  return false;
}

bool publish(std::string topic, std::string value) {
  return enqueue(publications, new Publication{std::move(topic), std::move(value)});
}

void onEvent(void *, esp_event_base_t, int32_t event, void *data) {
  static std::string topic, value;
  static size_t expected = 0;
  const auto info = static_cast<esp_mqtt_event_handle_t>(data);
  if (event == MQTT_EVENT_CONNECTED) {
    esp_mqtt_client_subscribe(info->client, (base + "+/set").c_str(), 0);
    esp_mqtt_client_subscribe(info->client, "homeassistant/status", 0);
    refresh.store(true);
    online.store(true);
    return;
  }
  if (event == MQTT_EVENT_DISCONNECTED) {
    topic.clear();
    value.clear();
    expected = 0;
    online.store(false);
    return;
  }
  if (event != MQTT_EVENT_DATA) return;
  if (info->current_data_offset == 0) {
    topic.clear();
    value.clear();
    expected = 0;
    if (info->retain || !info->topic || info->topic_len <= 0 || info->topic_len > 128 ||
        info->total_data_len <= 0 || info->total_data_len > MAX_COMMAND) return;
    expected = info->total_data_len;
    topic.assign(info->topic, info->topic_len);
  }
  if (!expected || info->current_data_offset < 0 || size_t(info->current_data_offset) != value.size() ||
      !info->data || info->data_len <= 0 || size_t(info->data_len) > expected - value.size()) {
    expected = 0;
    return;
  }
  value.append(info->data, info->data_len);
  if (value.size() != expected) return;
  expected = 0;
  if (topic == "homeassistant/status") {
    if (value == "online") refresh.store(true);
    return;
  }
  if (topic.compare(0, base.size(), base) || topic.size() <= base.size() + 4 ||
      topic.compare(topic.size() - 4, 4, "/set")) return;
  auto id = topic.substr(base.size(), topic.size() - base.size() - 4);
  if (!validId(id)) return;
  const auto queue = id == "display" || id == "text" ? display : commands;
  if (queue == display && !busPowered()) return;
  enqueue(queue, new Command{std::move(id), std::move(value)});
}

void stopClient() {
  if (!client) return;
  online.store(false);
  esp_mqtt_client_publish(client, availability.c_str(), "offline", 0, 1, 1);
  esp_mqtt_client_stop(client);
  esp_mqtt_client_destroy(client);
  client = nullptr;
  online.store(false);
}

bool startClient(const Profile &active) {
  const std::string uri = std::string(active.tls ? "mqtts://" : "mqtt://") + active.host + ":" + std::to_string(active.port);
  esp_mqtt_client_config_t cfg{};
#if ESP_IDF_VERSION_MAJOR >= 5
  cfg.broker.address.uri = uri.c_str();
  cfg.broker.verification.use_global_ca_store = false;
  if (active.tls) cfg.broker.verification.crt_bundle_attach = esp_crt_bundle_attach;
  cfg.credentials.client_id = device.id.c_str();
  cfg.credentials.username = active.user[0] ? active.user : nullptr;
  cfg.credentials.authentication.password = active.password[0] ? active.password : nullptr;
  cfg.session.last_will.topic = availability.c_str();
  cfg.session.last_will.msg = "offline";
  cfg.session.last_will.qos = 1;
  cfg.session.last_will.retain = true;
  cfg.network.disable_auto_reconnect = true;
  cfg.buffer.size = MAX_COMMAND + 256;
#else
  cfg.uri = uri.c_str();
  if (active.tls) cfg.crt_bundle_attach = esp_crt_bundle_attach;
  cfg.client_id = device.id.c_str();
  cfg.username = active.user[0] ? active.user : nullptr;
  cfg.password = active.password[0] ? active.password : nullptr;
  cfg.lwt_topic = availability.c_str();
  cfg.lwt_msg = "offline";
  cfg.lwt_qos = 1;
  cfg.lwt_retain = true;
  cfg.disable_auto_reconnect = true;
  cfg.buffer_size = MAX_COMMAND + 256;
#endif
  client = esp_mqtt_client_init(&cfg);
  if (!client) return false;
  if (esp_mqtt_client_register_event(client, MQTT_EVENT_ANY, onEvent, nullptr) == ESP_OK &&
      esp_mqtt_client_start(client) == ESP_OK) return true;
  esp_mqtt_client_destroy(client);
  client = nullptr;
  return false;
}

void worker(void *) {
  unsigned seenRevision = 0;
  uint32_t started = 0;
  bool wasOnline = false;
  Backoff backoff;
  for (;;) {
    Profile active;
    unsigned generation;
    {
      std::lock_guard<std::mutex> guard(profileLock);
      active = profile;
      generation = revision;
    }
    const uint32_t now = millis();
    if (generation != seenRevision || !network::up()) {
      stopClient();
      backoff.reset();
      seenRevision = generation;
      wasOnline = false;
    }
    const bool connected = online.load();
    if (connected && !wasOnline) {
      esp_mqtt_client_publish(client, availability.c_str(), "online", 0, 1, 1);
      backoff.reset();
    }
    if (client && !connected && (wasOnline || now - started >= 12000)) {
      stopClient();
      backoff.failed(millis());
    }
    wasOnline = connected;
    if (!client && active.host[0] && network::up() && backoff.ready(now)) {
      started = now;
      if (!startClient(active)) backoff.failed(millis());
    }
    Publication *raw = nullptr;
    while (xQueueReceive(publications, &raw, 0) == pdTRUE) {
      std::unique_ptr<Publication> work(raw);
      if (online.load() &&
          esp_mqtt_client_publish(client, work->topic.c_str(), work->value.c_str(), work->value.size(), 1, 1) < 0)
        refresh.store(true);
    }
    vTaskDelay(pdMS_TO_TICKS(50));
  }
}

void snapshot(uint32_t now) {
  struct Sample { uint32_t time, count; };
  static Sample history[61]{};
  static unsigned next = 0, used = 0;
  const auto attempts = timeouts();
  const auto oldest = history[used < 61 ? 0 : next];
  timeoutRate = attempts - (used && attempts >= oldest.count ? oldest.count : 0);
  history[next] = {now, attempts};
  next = (next + 1) % 61;
  if (used < 61) ++used;
  bool moving = false, homing = false;
  found = errors = outdatedCount = 0;
  JsonDocument faults, firmware;
  auto addresses = faults.to<JsonArray>();
  auto versionsByAddress = firmware.to<JsonArray>();
  for (unsigned address = 1; address <= MAX_ADDR; ++address) {
    const auto *item = module(address);
    if (!item || !item->known) continue;
    ++found;
    if (item->hasUid) {
      auto entry = versionsByAddress.add<JsonObject>();
      entry["address"] = address;
      entry["version"] = item->ping.fw;
      if (item->ping.bootloaderVersion) {
        entry["application"] = item->ping.applicationVersion;
        entry["bootloader"] = item->ping.bootloaderVersion;
        entry["chip"] = item->ping.chip;
        entry["revision"] = item->ping.revision;
        modulefw::Image latest{};
        if (modulefw::newestFor(item->ping.chip, item->ping.revision, latest)) {
          const bool old = catalog::outdated(item->ping.bootloaderVersion, item->ping.applicationVersion, &latest, modulefw::keepDevBuilds());
          entry["outdated"] = old;
          entry["latest"] = latest.version;
          if (old) ++outdatedCount;
        }
      }
    }
    if (!item->hasStatus) continue;
    const auto &status = item->status;
    homing |= status.mode == sfbus::M_HOMING;
    moving |= status.mode != sfbus::M_IDLE;
    const char *reason = nullptr;
    if (now - item->lastSeen > 10000) reason = "timeout";
    else if (status.stop == sfbus::R_STALL || status.stop == sfbus::R_NOHALL || status.stop == sfbus::R_TIMEOUT)
      reason = sfbus::STOP_NAMES[status.stop];
    if (reason) {
      ++errors;
      auto entry = addresses.add<JsonObject>();
      entry["address"] = address;
      entry["reason"] = reason;
    }
  }
  mode = !busPowered() ? "display off" : errors ? "error" : homing ? "homing" : moving ? "moving" : "idle";
  errorDetails.clear();
  versions.clear();
  serializeJson(faults, errorDetails);
  serializeJson(firmware, versions);
}

bool textField(JsonObjectConst input, const char *key, char *out, size_t capacity) {
  if (input[key].isUnbound()) return true;
  const JsonString text = input[key].as<JsonString>();
  if (text.isNull() || text.size() >= capacity || strlen(text.c_str()) != text.size()) return false;
  memset(out, 0, capacity);
  memcpy(out, text.c_str(), text.size());
  return true;
}

}  // namespace

bool Entities::add(Type type, const char *id, const char *name, Getter get, Setter set, JsonObjectConst options) {
  if (!id || !name || !*name || !validId(id) || registry.size() >= MAX_ENTITIES ||
      std::any_of(registry.begin(), registry.end(), [id](const Entity &e) { return e.id == id; })) return false;
  Entity entity{type, id, name, std::move(get), std::move(set), {}, {}, false};
  if (!options.isNull()) entity.options.set(options);
  registry.push_back(std::move(entity));
  return true;
}

bool Entities::dynamicOptions(const char *id, OptionsGetter get) {
  for (auto &entity : registry)
    if (entity.id == id && entity.type == Type::select) { entity.optionsGet = std::move(get); return true; }
  return false;
}

void addControllerEntities(Runtime &runtime) {
  auto &entities = runtime.ha();
  entities.add(Type::sensor, "status", "Status", [] { return mode; });
  entities.add(Type::sensor, "modules", "Modules found", [] { return std::to_string(found); });
  JsonDocument options;
  uint8_t mac[6]{};
  esp_read_mac(mac, ESP_MAC_WIFI_STA);
  char id[24];
  snprintf(id, sizeof id, "split-flap-%02x%02x%02x", mac[3], mac[4], mac[5]);
  base = baseTopic(id);
  availability = base + "availability";
  options["json_attributes_topic"] = base + "modules_error/attributes";
  entities.add(Type::sensor, "modules_error", "Modules with errors", [] { return std::to_string(errors); }, {},
               options.as<JsonObjectConst>());
  options.clear();
  options["entity_category"] = "diagnostic";
  entities.add(Type::sensor, "timeouts", "Bus timeouts per minute", [] { return std::to_string(timeoutRate); }, {},
               options.as<JsonObjectConst>());
  options["device_class"] = "signal_strength";
  options["unit_of_measurement"] = "dBm";
  entities.add(Type::sensor, "rssi", "Wi-Fi signal", [] { return std::to_string(network::status().rssi); }, {},
               options.as<JsonObjectConst>());
  auto addRailSensor = [&](const char *id, const char *name, const char *deviceClass, const char *unit,
                           Entities::Getter get, const char *readingTopic) {
    JsonDocument diagnostic;
    diagnostic["entity_category"] = "diagnostic";
    diagnostic["device_class"] = deviceClass;
    diagnostic["unit_of_measurement"] = unit;
    diagnostic["state_class"] = "measurement";
    diagnostic["availability_mode"] = "all";
    auto sources = diagnostic["availability"].to<JsonArray>();
    sources.add<JsonObject>()["topic"] = availability;
    sources.add<JsonObject>()["topic"] = base + readingTopic;
    entities.add(Type::sensor, id, name, std::move(get), {}, diagnostic.as<JsonObjectConst>());
  };
  addRailSensor("supply_voltage", "Supply voltage", "voltage", "V", [] {
    const auto power = carrier::snapshot().power;
    return power.voltageValid ? std::to_string(power.volts) : "None";
  }, "board_voltage/availability");
  addRailSensor("supply_current", "Supply current", "current", "A", [] {
    const auto power = carrier::snapshot().power;
    return power.currentValid ? std::to_string(power.amps) : "None";
  }, "board_current/availability");
  addRailSensor("supply_power", "Supply power", "power", "W", [] {
    const auto power = carrier::snapshot().power;
    return power.currentValid ? std::to_string(power.watts) : "None";
  }, "board_current/availability");
  options.remove("device_class");
  options.remove("unit_of_measurement");
  options["json_attributes_topic"] = base + "firmware/attributes";
  entities.add(Type::sensor, "firmware", "Firmware", [] { return SFCTL_VERSION; }, {}, options.as<JsonObjectConst>());
  entities.add(Type::sensor, "modules_outdated", "Outdated modules", [] { return std::to_string(outdatedCount); }, {},
               options.as<JsonObjectConst>());
  entities.add(Type::update, "controller_update", "Firmware update", [] {
    JsonDocument document;
    ota::homeAssistantState(document.to<JsonObject>());
    std::string result;
    serializeJson(document, result);
    return result;
  }, [](const std::string &command) { if (command == "INSTALL") ota::install(); });
  options.clear();
  options["help"] = "Turns every module to its home flap.";
  entities.add(Type::button, "home", "Home all", {}, {}, options.as<JsonObjectConst>());
  options["help"] = "Stops every module where it is.";
  entities.add(Type::button, "stop", "Stop all", {}, {}, options.as<JsonObjectConst>());
  options.clear();
  options["entity_category"] = "config";
  entities.add(Type::button, "scan", "Scan", {}, {}, options.as<JsonObjectConst>());
  // Installs the newest image the controller holds on every out-of-date module (one run per chip and revision).
  entities.add(Type::button, "update_modules", "Update modules", {}, [](const std::string &) {
    size_t count = 0;
    if (const char *why = modulefw::queueOutdated(count)) Console.printf("Update modules: %s\n", why);
  }, options.as<JsonObjectConst>());
  options.clear();
  options["help"] = "On at every start: the app leaves the modules alone until this is turned off.";
  entities.add(Type::toggle, "pause", "Pause updates",
               [&runtime] { return runtime.automaticUpdatesPaused() ? "ON" : "OFF"; }, {}, options.as<JsonObjectConst>());
  options.clear();
  options["max"] = 255;
  options["help"] = "Spells text from row 1, column 1, wrapping at the row's end. Characters not on a drum are skipped.";
  entities.add(Type::text, "text", "Display text", {}, {}, options.as<JsonObjectConst>());
  device.id = id;
  appFirst = registry.size();
}

bool connected() { return online.load(); }

bool begin(const char *model) {
  device.model = model;
  device.version = SFCTL_VERSION;
  Preferences stored;
  if (stored.begin("sfmqtt", true) && stored.getBytesLength("profile") == sizeof profile)
    stored.getBytes("profile", &profile, sizeof profile);
  commands = xQueueCreate(8, sizeof(Command *));
  display = xQueueCreate(2, sizeof(Command *));
  publications = xQueueCreate(12, sizeof(Publication *));
  if (commands && display && publications &&
      xTaskCreate(worker, "sfmqtt", 6144, nullptr, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  for (auto queue : {commands, display, publications}) if (queue) vQueueDelete(queue);
  commands = display = publications = nullptr;
  return false;
}

void settings(JsonObject output) {
  std::lock_guard<std::mutex> guard(profileLock);
  output["host"] = profile.host;
  output["port"] = profile.port;
  output["username"] = profile.user;
  output["name"] = profile.name;
  output["tls"] = profile.tls;
  output["connected"] = online.load();
}

bool configure(JsonObjectConst input) {
  std::lock_guard<std::mutex> guard(profileLock);
  Profile next = profile;
  if (!textField(input, "host", next.host, sizeof next.host) ||
      !textField(input, "username", next.user, sizeof next.user) ||
      !textField(input, "password", next.password, sizeof next.password) ||
      !textField(input, "name", next.name, sizeof next.name) || !next.name[0]) return false;
  for (const char *c = next.host; *c; ++c)
    if (!isalnum(static_cast<unsigned char>(*c)) && *c != '.' && *c != '-') return false;
  if (!input["port"].isUnbound()) {
    if (!input["port"].is<uint16_t>() || !input["port"].as<uint16_t>()) return false;
    next.port = input["port"];
  }
  if (!input["tls"].isUnbound()) {
    if (!input["tls"].is<bool>()) return false;
    next.tls = input["tls"];
  }
  Preferences stored;
  if (!stored.begin("sfmqtt") || stored.putBytes("profile", &next, sizeof next) != sizeof next) return false;
  profile = next;
  ++revision;
  return true;
}

bool console(const std::string &line) {
  if (line == "mqtt") {
    JsonDocument result;
    settings(result.to<JsonObject>());
    serializeJson(result, Console);
    Console.println();
    return true;
  }
  if (line.compare(0, 9, "mqtt set ")) return false;
  JsonDocument input;
  if (deserializeJson(input, line.c_str() + 9) || !input.is<JsonObject>() || !configure(input.as<JsonObjectConst>()))
    Console.println("invalid MQTT profile or settings could not be stored");
  else Console.println("MQTT settings saved");
  return true;
}

bool serviceConsole(Runtime &runtime, bool &stopCycle) {
  if (!commands) return false;
  Command *raw = nullptr;
  bool interrupts = false;
  bool changed = false;
  if (xQueueReceive(commands, &raw, 0) == pdTRUE) {
    std::unique_ptr<Command> work(raw);
    changed = true;
    if (work->id == "pause" && (work->value == "ON" || work->value == "OFF")) {
      runtime.pauseAutomaticUpdates(work->value == "ON");
    } else if (work->value == "PRESS" && (work->id == "stop" || work->id == "home")) {
      const bool stop = work->id == "stop";
      if (stop || restoreIfReset(sfbus::ADDR_BCAST)) {
        sfbus::Frame none;
        sfbus::Status reply;
        interrupts = stop ? request(sfbus::ADDR_BCAST, sfbus::C_STOP, none)
                          : startMotor(sfbus::ADDR_BCAST, sfbus::C_HOME, reply) != Start::failed;
        if (stop) stopCycle = true;
        else if (interrupts) for (unsigned address = 1; address <= MAX_ADDR; ++address) trackMotion(address);
      }
    } else if (work->id == "scan" && work->value == "PRESS") {
      scan(MAX_ADDR);
    } else {
      for (const auto &entity : registry)
        if (entity.id == work->id && entity.set && (entity.type != Type::button || work->value == "PRESS"))
          entity.set(work->value);
    }
  }

  const uint32_t now = millis();
  if (now - lastSnapshot >= 1000) {
    lastSnapshot = now;
    snapshot(now);
    changed = true;
  }
  if (changed) refreshValues();
  if (!online.load()) return interrupts;
  static size_t nextDiscovery = 0;
  static size_t nextState = 0;
  static std::string oldErrors, oldVersions;
  static int lastVoltage = -1, lastCurrent = -1;
  if (refresh.exchange(false)) {
    nextDiscovery = nextState = 0;
    detailsPublished = false;
    lastVoltage = lastCurrent = -1;
    {
      std::lock_guard<std::mutex> guard(profileLock);
      device.name = profile.name;
    }
    device.url = std::string("http://") + network::status().hostname + ".local/";
    for (auto &entity : registry) entity.published = false;
  }
  if (nextDiscovery < registry.size()) {
    const auto &entity = registry[nextDiscovery];
    JsonDocument document;
    discover(document.to<JsonObject>(), entity.type, device, entity.id, entity.name,
             bool(entity.get), writable(entity), entity.options.as<JsonObjectConst>());
    std::string payload;
    serializeJson(document, payload);
    if (publish(discoveryTopic(entity.type, device.id, entity.id), std::move(payload))) ++nextDiscovery;
    return interrupts;
  }
  for (auto &entity : registry) {   // a select whose choices changed
    if (!entity.rediscover) continue;
    JsonDocument document;
    discover(document.to<JsonObject>(), entity.type, device, entity.id, entity.name,
             bool(entity.get), writable(entity), entity.options.as<JsonObjectConst>());
    std::string payload;
    serializeJson(document, payload);
    if (publish(discoveryTopic(entity.type, device.id, entity.id), std::move(payload))) entity.rediscover = false;
    return interrupts;
  }
  static uint32_t lastState = 0;
  if (now - lastState < 50) return interrupts;
  lastState = now;
  const auto power = carrier::snapshot().power;
  if (lastVoltage != power.voltageValid &&
      publish(base + "board_voltage/availability", power.voltageValid ? "online" : "offline"))
    lastVoltage = power.voltageValid;
  if (lastCurrent != power.currentValid &&
      publish(base + "board_current/availability", power.currentValid ? "online" : "offline"))
    lastCurrent = power.currentValid;
  if (!detailsPublished || errorDetails != oldErrors || versions != oldVersions) {
    const auto first = publish(base + "modules_error/attributes", "{\"errors\":" + errorDetails + "}");
    const auto second = publish(base + "firmware/attributes",
                                std::string("{\"controller\":\"") + SFCTL_CONTROLLER_BASE + "\",\"modules\":" + versions + "}");
    detailsPublished = first && second;
    if (detailsPublished) { oldErrors = errorDetails; oldVersions = versions; }
  }
  auto &entity = registry[nextState];
  nextState = (nextState + 1) % registry.size();
  if (entity.get) {
    auto value = entity.get();
    if ((!entity.published || entity.lastState != value) && publish(base + entity.id + "/state", value)) {
      entity.lastState = std::move(value);
      entity.published = true;
    }
  }
  return interrupts;
}

void controls(JsonObject output) {
  std::lock_guard<std::mutex> guard(valuesLock);
  auto list = output["controls"].to<JsonArray>();
  for (size_t i = 0; i < registry.size(); ++i) {
    const auto &entity = registry[i];
    if (entity.type == Type::update) continue;  // the Update page owns firmware installs
    auto item = list.add<JsonObject>();
    item["id"] = entity.id;
    item["name"] = entity.name;
    item["type"] = component(entity.type);
    item["group"] = i >= appFirst ? "app" : "controller";
    item["writable"] = writable(entity);
    if (entity.get && i < values.size()) item["value"] = values[i];
    const auto options = entity.options.as<JsonObjectConst>();
    for (const char *key : {"options", "min", "max", "step", "unit_of_measurement", "device_class", "help",
                            "section", "when", "optionHelp"})
      if (!options[key].isNull()) item[key] = options[key];
  }
}

const char *command(const std::string &id, const std::string &value) {
  const auto entity = std::find_if(registry.begin(), registry.end(), [&](const Entity &e) { return e.id == id; });
  if (entity == registry.end() || entity->type == Type::update) return "No such control";
  if (!writable(*entity)) return "This control is read-only";
  std::unique_lock<std::mutex> guard(valuesLock);   // dynamic options change on the console task
  const auto options = entity->options.as<JsonObjectConst>();
  switch (entity->type) {
    case Type::button:
      if (value != "PRESS") return "Expected PRESS";
      break;
    case Type::toggle:
      if (value != "ON" && value != "OFF") return "Expected ON or OFF";
      break;
    case Type::select: {
      bool listed = false;
      for (const auto option : options["options"].as<JsonArrayConst>()) {
        const char *text = option.as<const char *>();
        listed |= text && value == text;
      }
      if (!listed) return "Not one of this control's options";
      break;
    }
    case Type::number: {
      char *end = nullptr;
      const double number = strtod(value.c_str(), &end);
      if (value.empty() || *end || !std::isfinite(number) ||
          (!options["min"].isNull() && number < options["min"].as<double>()) ||
          (!options["max"].isNull() && number > options["max"].as<double>())) return "Number out of range";
      break;
    }
    case Type::text:
      if (value.size() > (options["max"] | 255u)) return "Text is too long";
      break;
    default:
      break;
  }
  guard.unlock();
  const bool toDisplay = id == "text";
  if (toDisplay && !busPowered()) return "Display off";
  if (!enqueue(toDisplay ? display : commands, new Command{id, value})) return "Controller busy, try again";
  return nullptr;
}

void serviceDisplay(Runtime &runtime) {
  if (!display || runtime.busy()) return;
  Command *raw = nullptr;
  if (xQueueReceive(display, &raw, 0) != pdTRUE) return;
  std::unique_ptr<Command> work(raw);
  if (!busPowered()) return;
  bool accepted = false;
  if (work->id == "text") {
    uint32_t row = 1, column = 1;
    for (size_t offset = 0; offset < work->value.size() && row <= runtime.rows();) {
      const auto byte = static_cast<unsigned char>(work->value[offset]);
      const size_t length = byte < 0x80 ? 1 : byte < 0xe0 ? 2 : byte < 0xf0 ? 3 : 4;
      if (byte == '\n') { ++row; column = 1; }
      else {
        accepted |= runtime.setCell(row, column++, work->value.substr(offset, length)) == CellError::none;
        if (column > runtime.columns()) { column = 1; ++row; }
      }
      offset += length;
    }
  } else {
    JsonDocument input;
    if (deserializeJson(input, work->value) || !input["rows"].is<JsonArrayConst>()) return;
    uint32_t row = 1;
    for (const auto items : input["rows"].as<JsonArrayConst>()) {
      if (row > runtime.rows()) break;
      uint32_t column = 1;
      for (const auto item : items.as<JsonArrayConst>()) {
        if (column > runtime.columns()) break;
        if (item.is<const char *>()) accepted |= runtime.setCell(row, column, item.as<std::string>()) == CellError::none;
        ++column;
      }
      ++row;
    }
  }
  if (accepted) runtime.commit();
}

}  // namespace sfctl::ha
