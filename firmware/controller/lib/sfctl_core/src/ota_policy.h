#pragma once

#include <ArduinoJson.h>
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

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
  std::string project;  // the image must carry this project and the running board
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
    candidate.project = project;
    candidate.version = name;
    candidate.url = SITE + path;
    candidate.size = size;
    newest = version;
    best = std::move(candidate);
  }
  return best;
}

// Every app in the catalog built for this board and chip, with its newest image. A different app can be
// installed over the running one: the controller and every app share the board's partitions and settings.
struct AppOffer {
  std::string project;
  std::string name;  // the release's display name
  std::string controller;  // the controller release its controller code comes from, when the catalog says
  bool prerelease = false;
  Image image;
};

inline bool validProject(const char *project) {
  const size_t length = project ? strlen(project) : 0;
  return length && length < 24 && strspn(project, "abcdefghijklmnopqrstuvwxyz0123456789-") == length;
}

inline std::vector<AppOffer> selectApps(JsonObjectConst index, const char *board, const char *chip,
                                        bool includePrereleases, uint32_t maxSize) {
  std::vector<AppOffer> apps;
  if (index["schema"] != 1) return apps;
  for (JsonPairConst component : index["components"].as<JsonObjectConst>()) {
    const char *project = component.key().c_str();
    if (!validProject(project)) continue;
    AppOffer offer;
    offer.image = select(index, project, board, chip, "", includePrereleases, maxSize);
    if (offer.image.version.empty()) continue;
    for (JsonObjectConst release : component.value()["versions"].as<JsonArrayConst>()) {
      if (release["version"] != offer.image.version.c_str()) continue;
      offer.prerelease = release["prerelease"] | true;
      const char *base = release["controller"] | "";
      Version parsed;   // a version, optionally with "+" (newer controller code than that release)
      std::string plain(base);
      if (!plain.empty() && plain.back() == '+') plain.pop_back();
      if (parseVersion(plain.c_str(), parsed)) offer.controller = base;
    }
    const char *name = component.value()["name"] | project;
    offer.project = project;
    offer.name = strlen(name) <= 64 ? name : project;  // 64: room on the Update page, nothing in the image
    apps.push_back(std::move(offer));
  }
  std::sort(apps.begin(), apps.end(), [](const AppOffer &a, const AppOffer &b) { return a.name < b.name; });
  return apps;
}

// Module update images (SFP1 packages) published with the module releases. For each chip and board revision,
// the newest release that carries one, honouring the same pre-release setting as the controller's own
// updates. name is the file name the controller stores it under: "<env>-<version>.sfp".
struct ModuleImage {
  std::string version;
  std::string env;   // the release's image key, e.g. "app-py32"
  std::string name;
  std::string url;
  uint32_t size = 0;
  uint32_t number = 0;          // the numeric version in the image header
  uint16_t chip = 0;
  uint16_t revision = 0;
  std::array<uint8_t, 32> hash{};
};

inline std::vector<ModuleImage> selectModules(JsonObjectConst index, bool includePrereleases, uint32_t maxSize) {
  std::vector<ModuleImage> best;
  std::vector<Version> bestVersion;
  if (index["schema"] != 1) return best;
  for (JsonObjectConst release : index["components"]["module"]["versions"].as<JsonArrayConst>()) {
    const char *name = release["version"].as<const char *>();
    Version version;
    if (!parseVersion(name, version) || !release["prerelease"].is<bool>()) continue;
    if (!includePrereleases && (version.candidate || version.parts[0] == 0 || release["prerelease"].as<bool>()))
      continue;
    for (JsonPairConst env : release["images"].as<JsonObjectConst>()) {
      const JsonObjectConst update = env.value()["update"];
      if (!update["chip_id"].is<uint16_t>() || !update["revision_id"].is<uint16_t>() ||
          !update["version"].is<uint32_t>() || !update["size"].is<uint32_t>()) continue;
      const uint32_t size = update["size"];
      if (size <= 20 || size > maxSize) continue;
      const auto path = std::string("firmware/module/") + name + "/" + env.key().c_str() + "/application.sfp";
      if (update["url"] != path) continue;
      ModuleImage candidate;
      if (!parseHash(update["sha256"], candidate.hash)) continue;
      candidate.version = name;
      candidate.env = env.key().c_str();
      candidate.name = candidate.env + "-" + name + ".sfp";
      candidate.url = SITE + path;
      candidate.size = size;
      candidate.number = update["version"];
      candidate.chip = update["chip_id"];
      candidate.revision = update["revision_id"];
      size_t slot = 0;
      while (slot < best.size() && (best[slot].chip != candidate.chip || best[slot].revision != candidate.revision))
        ++slot;
      if (slot == best.size()) {
        best.push_back(std::move(candidate));
        bestVersion.push_back(version);
      } else if (bestVersion[slot] < version) {
        best[slot] = std::move(candidate);
        bestVersion[slot] = version;
      }
    }
  }
  return best;
}

// Anonymous update counts: one GET to a GoatCounter endpoint per image installed or downloaded from the
// catalog, carrying only the path below. A fork can count to its own site with
// '-DSFCTL_UPDATE_COUNT_URL="https://<code>.goatcounter.com/count"'; -DSFCTL_NO_UPDATE_COUNT builds without it.
#if defined(SFCTL_NO_UPDATE_COUNT)
inline constexpr char COUNT_URL[] = "";
#elif defined(SFCTL_UPDATE_COUNT_URL)
inline constexpr char COUNT_URL[] = SFCTL_UPDATE_COUNT_URL;
#else
inline constexpr char COUNT_URL[] = "https://split-flap.goatcounter.com/count";
#endif

// "ota/<component>/<version>/<target>", e.g. ota/controller/0.1.0-rc.7/controller or ota/module/0.1.0/app-py32.
inline std::string countPath(const std::string &component, const std::string &version, const std::string &target) {
  return "ota/" + component + "/" + version + "/" + target;
}

// The counter request for a path, or "" when counts are built out or the path holds a character that would
// need escaping (catalog names never do).
inline std::string countUrl(const char *endpoint, const std::string &path) {
  if (!endpoint || !*endpoint || path.empty() ||
      path.find_first_not_of("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-/") != std::string::npos)
    return {};
  return std::string(endpoint) + "?p=" + path + "&t=" + path + "&e=true";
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
