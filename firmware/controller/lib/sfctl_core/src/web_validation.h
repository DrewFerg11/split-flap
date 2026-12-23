#pragma once

#include <ArduinoJson.h>
#include <cstring>
#include <stdint.h>
#include "sfbus.h"

namespace sfctl {
namespace web {

enum class Action : uint8_t { invalid, identify, home, test, flap, nudge, stop, scan, homeAll, place, cycle };

inline Action parseAction(const char *name) {
  if (!strcmp(name, "identify")) return Action::identify;
  if (!strcmp(name, "home")) return Action::home;
  if (!strcmp(name, "test")) return Action::test;
  if (!strcmp(name, "flap")) return Action::flap;
  if (!strcmp(name, "nudge")) return Action::nudge;
  if (!strcmp(name, "stop")) return Action::stop;
  if (!strcmp(name, "scan")) return Action::scan;
  if (!strcmp(name, "home-all")) return Action::homeAll;
  if (!strcmp(name, "place")) return Action::place;
  if (!strcmp(name, "cycle")) return Action::cycle;
  return Action::invalid;
}

inline bool moduleRoute(const char *path, uint8_t maxAddress, uint8_t &address, const char *&suffix) {
  constexpr char prefix[] = "/api/modules/";
  if (strncmp(path, prefix, sizeof prefix - 1) != 0) return false;
  const char *at = path + sizeof prefix - 1;
  if (*at < '1' || *at > '9') return false;
  unsigned number = 0;
  while (*at >= '0' && *at <= '9') {
    number = number * 10 + unsigned(*at++ - '0');
    if (number > maxAddress) return false;
  }
  if (*at != '/' || !at[1]) return false;
  address = static_cast<uint8_t>(number);
  suffix = at + 1;
  return true;
}

// Encoder counts for a nudge, or 0 if it isn't a forward move of at most one drum revolution.
inline int32_t nudgeCounts(JsonVariantConst counts, int32_t cpr) {
  if (!counts.is<int32_t>()) return 0;
  const auto value = counts.as<int32_t>();
  return value >= 1 && value <= cpr ? value : 0;
}

inline bool validSetting(size_t key, int32_t value) {
  using namespace sfbus;
  switch (key) {
    case K_CPR: return value >= 100 && value <= 200000;
    case K_FLAPS: return value >= 1 && value <= 64;
    case K_FAST: case K_SLOW: case K_HOME: return value >= 0 && value <= 100;
    case K_AUTO: case K_DIR: return value >= 0 && value <= 1;
    case K_REST: return value >= -1 && value < 64;
    case K_FOFF: return value >= -200000 && value <= 200000;
    case K_ZONE: case K_DZONE: case K_LEAD: return value >= 0 && value <= 200000;
    case K_RAMP: case K_STALL: return value >= 0 && value <= 60000;
    case K_ILIM: return value >= 0 && value <= 65535;
    default: return false;
  }
}

// Accept sparse key updates. Reject the entire payload if a key is unknown or a value is invalid.
inline bool readSettings(JsonObjectConst input, int32_t *values, bool *present, bool enforceRanges = true) {
  using namespace sfbus;
  if (!input.size()) return false;
  for (JsonPairConst item : input) {
    size_t key = 0;
    while (key < K_COUNT && strcmp(KEY_NAMES[key], item.key().c_str())) ++key;
    if (key == K_COUNT || !item.value().is<int32_t>()) return false;
    const auto value = item.value().as<int32_t>();
    if (enforceRanges && !validSetting(key, value)) return false;
    values[key] = value;
    present[key] = true;
  }
  return true;
}

// Resolve the observed backup UIDs before touching settings or persistent files.
template <typename Resolve>
const char *remapBoard(JsonObject board, JsonArrayConst pairs, uint8_t maxAddress,
                       uint8_t *mapping, Resolve resolve) {
  bool seen[256]{};
  if (!board.size() && pairs.size()) return "Module mappings need a board layout";
  for (JsonObjectConst pair : pairs) {
    if (!pair["address"].is<uint8_t>() || !pair["uid"].is<const char *>()) return "Invalid module mapping";
    const uint8_t old = pair["address"];
    const uint8_t current = resolve(pair["uid"].as<const char *>());
    if (!current || current > maxAddress) return "A mapped module UID is missing. Scan connected modules and retry.";
    if (!old || old > maxAddress || mapping[old] || seen[current]) return "Invalid or repeated module mapping";
    mapping[old] = current;
    seen[current] = true;
  }

  bool addresses[256]{};
  const auto cells = board["cells"].as<JsonArray>();
  for (JsonObject cell : cells) {
    if (!cell["address"].is<uint8_t>()) return "Invalid board address";
    const uint8_t old = cell["address"];
    if (!old || old > maxAddress || addresses[old]) return "Invalid or repeated board address";
    addresses[old] = true;
    // A UID-bound cell resolves its address at runtime. Keep its unique layout address
    // even when the module now occupies an address used by an older address-only cell.
    if (mapping[old] && cell["uid"].isUnbound()) cell["address"] = mapping[old];
  }
  for (unsigned i = 1; i <= maxAddress; ++i)
    if (mapping[i] && !addresses[i]) return "Module mapping is absent from the board";
  return nullptr;
}

}  // namespace web
}  // namespace sfctl
