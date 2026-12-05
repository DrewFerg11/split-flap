#pragma once

#include <ArduinoJson.h>
#include <array>
#include <cstdint>
#include <cstring>
#include <string>

namespace sfctl::ota {

inline constexpr char SITE[] = "https://drewferg11.github.io/split-flap/";
inline constexpr char INDEX[] = "https://drewferg11.github.io/split-flap/firmware/index.json";

struct Version {
  std::array<uint32_t, 3> parts{};
  uint32_t rc = 0;
  bool candidate = false;

  bool operator<(const Version &other) const {
    if (parts != other.parts) return parts < other.parts;
    if (candidate != other.candidate) return candidate;
    return rc < other.rc;
  }
};

inline bool number(const char *&text, uint32_t &out) {
  if (*text < '0' || *text > '9') return false;
  if (*text == '0' && text[1] >= '0' && text[1] <= '9') return false;
  out = 0;
  while (*text >= '0' && *text <= '9') {
    const unsigned digit = *text++ - '0';
    if (out > (UINT32_MAX - digit) / 10) return false;
    out = out * 10 + digit;
  }
  return true;
}

inline bool parseVersion(const char *text, Version &version) {
  version = {};
  if (!text || !number(text, version.parts[0]) || *text++ != '.' ||
      !number(text, version.parts[1]) || *text++ != '.' || !number(text, version.parts[2])) return false;
  if (!*text) return true;
  version.candidate = true;
  return !strncmp(text, "-rc.", 4) && (text += 4, number(text, version.rc)) && !*text;
}

inline int hexDigit(char value) {
  if (value >= '0' && value <= '9') return value - '0';
  if (value >= 'a' && value <= 'f') return value - 'a' + 10;
  return -1;
}

inline bool parseHash(const char *text, std::array<uint8_t, 32> &hash) {
  if (!text || strlen(text) != hash.size() * 2) return false;
  for (size_t i = 0; i < hash.size(); ++i) {
    const int high = hexDigit(text[2 * i]);
    const int low = hexDigit(text[2 * i + 1]);
    if (high < 0 || low < 0) return false;
    hash[i] = static_cast<uint8_t>((high << 4) | low);
  }
  return true;
}

struct Image {
  std::string version;
  std::string url;
  uint32_t size = 0;
  std::array<uint8_t, 32> hash{};
};

inline Image select(JsonObjectConst index, const char *project, const char *board, const char *chip,
                    const char *running, bool includePrereleases, uint32_t maxSize) {
  if (index["schema"] != 1) return {};
  Image best;
  Version installed, newest;
  const bool hasInstalled = parseVersion(running, installed);
  for (JsonObjectConst release : index["components"][project]["versions"].as<JsonArrayConst>()) {
    const char *name = release["version"].as<const char *>();
    Version version;
    if (!parseVersion(name, version) || (hasInstalled && !(installed < version)) ||
        (!best.version.empty() && !(newest < version)) || !release["prerelease"].is<bool>()) continue;
    if (!includePrereleases && (version.candidate || version.parts[0] == 0 || release["prerelease"].as<bool>()))
      continue;
    const JsonObjectConst env = release["envs"][board];
    if (env["project"] != project || env["chip"] != chip || !env["size"].is<uint32_t>()) continue;
    const uint32_t size = env["size"];
    if (!size || size > maxSize) continue;
    const auto path = std::string("firmware/") + project + "/" + name + "/" + board + "/firmware.bin";
    if (env["ota"] != path || env["url"] != path) continue;
    Image candidate;
    if (!parseHash(env["sha256"], candidate.hash)) continue;
    candidate.version = name;
    candidate.url = SITE + path;
    candidate.size = size;
    newest = version;
    best = std::move(candidate);
  }
  return best;
}

inline constexpr uint32_t HEALTHY_MS = 30000;
inline constexpr uint32_t ROLLBACK_MS = 120000;
inline constexpr uint32_t CHECK_MS = 24 * 60 * 60 * 1000;

enum class BootDecision { wait, confirm, rollback };

inline BootDecision bootDecision(uint32_t uptime, bool busReady, bool wifiRequired, bool wifiUp) {
  if (uptime >= HEALTHY_MS && busReady && (!wifiRequired || wifiUp)) return BootDecision::confirm;
  if (uptime >= ROLLBACK_MS) return BootDecision::rollback;
  return BootDecision::wait;
}

}  // namespace sfctl::ota
