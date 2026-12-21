#pragma once

#include <ArduinoJson.h>
#include <algorithm>
#include <cstdint>
#include <string>

namespace sfctl::ha {

enum class Type { sensor, binarySensor, select, toggle, button, number, text, update };

inline const char *component(Type type) {
  switch (type) {
    case Type::sensor: return "sensor";
    case Type::binarySensor: return "binary_sensor";
    case Type::select: return "select";
    case Type::toggle: return "switch";
    case Type::button: return "button";
    case Type::number: return "number";
    case Type::text: return "text";
    case Type::update: return "update";
  }
  return "";
}

inline bool validId(const std::string &id) {
  return !id.empty() && id.size() <= 40 && std::all_of(id.begin(), id.end(), [](char c) {
    return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_';
  });
}

inline std::string baseTopic(const std::string &id) { return "split-flap/" + id + "/"; }
inline std::string discoveryTopic(Type type, const std::string &id, const std::string &object) {
  return std::string("homeassistant/") + component(type) + "/" + id + "/" + object + "/config";
}

struct Device {
  std::string id, name, model, version, url;
};

inline void discover(JsonObject out, Type type, const Device &device, const std::string &object,
                     const std::string &name, bool readable, bool writable, JsonObjectConst options = {}) {
  out.set(options);
  // Web page hints, not Home Assistant discovery fields: the one-line explanation, the App page group it sits
  // in, when it applies ({"<control id>": [values]}) and what each choice does ({"<option>": text}).
  out.remove("help");
  out.remove("optionHelp");
  out.remove("section");
  out.remove("when");
  const std::string base = baseTopic(device.id);
  out["name"] = name;
  out["unique_id"] = device.id + "_" + object;
  if (out["availability"].isNull()) out["availability_topic"] = base + "availability";
  if (readable) out["state_topic"] = base + object + "/state";
  if (writable) out["command_topic"] = base + object + "/set";
  JsonObject info = out["device"].to<JsonObject>();
  info["identifiers"].to<JsonArray>().add(device.id);
  info["name"] = device.name;
  info["manufacturer"] = "split-flap";
  info["model"] = device.model;
  info["sw_version"] = device.version;
  info["configuration_url"] = device.url;
  if (type == Type::update) out["payload_install"] = "INSTALL";
  if (type == Type::button) out["payload_press"] = "PRESS";
}

struct Backoff {
  uint32_t started = 0, wait = 0, next = 1000;
  bool ready(uint32_t now) const { return now - started >= wait; }
  void failed(uint32_t now) {
    started = now;
    wait = next;
    next = std::min<uint32_t>(next * 2, 60000);
  }
  void reset() { *this = {}; }
};

}  // namespace sfctl::ha
