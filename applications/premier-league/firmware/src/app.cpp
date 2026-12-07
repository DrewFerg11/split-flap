#include "runtime.h"
#include "drums.h"
#include "league.h"
#include "source.h"

#include <Arduino.h>
#include <algorithm>
#include <atomic>
#include <memory>
#include <mutex>

namespace epl {
namespace {

struct Profile {
  char token[80]{};
  Mode mode = Mode::automatic;
  Stat stat = Stat::points;
  char highlight[20]{};
};

constexpr uint32_t PAGE_MS = 30000;
constexpr uint32_t STANDINGS_SECONDS = 900;

bool copyText(JsonObjectConst input, const char *key, char *out, size_t capacity) {
  if (input[key].isUnbound()) return true;
  const auto value = input[key].as<JsonString>();
  if (value.isNull() || value.size() >= capacity || strlen(value.c_str()) != value.size()) return false;
  for (size_t i = 0; i < value.size(); ++i) if (value.c_str()[i] < 0x20) return false;
  memcpy(out, value.c_str(), value.size() + 1);
  return true;
}

template <typename Enum, size_t N>
bool choose(JsonVariantConst input, const char *const (&labels)[N], Enum &output) {
  if (input.isUnbound()) return true;
  for (unsigned i = 0; i < N; ++i)
    if (input == labels[i]) { output = static_cast<Enum>(i); return true; }
  return false;
}

class PremierLeague final : public sfctl::App {
 public:
  const char *name() const override { return "epl"; }
  bool hasWebSettings() const override { return true; }
  const char *webAttribution() const override { return "Football data provided by the Football-Data.org API"; }
  const char *webMode() const override { return MODE_NAMES[shown.load()]; }
  void begin(sfctl::Runtime &controller) override;
  void loop() override;
  bool webRequest(const char *route, bool write, JsonObjectConst input, JsonObject output) override;
  bool consoleCommand(const std::string &line) override;
  void onCommitDone(const sfctl::CommitResult &result) override;

 private:
  bool configure(JsonObjectConst input);
  void settings(JsonObject out);
  void worker();
  void registerEntities();

  sfctl::Runtime *runtime = nullptr;
  FootballData source;
  std::mutex lock;
  Profile profile;
  std::shared_ptr<const Data> published = std::make_shared<Data>();
  std::atomic<unsigned> shown{0};
  std::atomic<bool> sourceOk{false};
  std::atomic<uint32_t> nextUpdate{0};
  std::atomic<unsigned> liveGames{0};
  std::atomic<unsigned> change{1};
  unsigned painted = 0, page = 0;
  uint32_t rotateAt = 0;
  uint16_t nextRow = 0;
  Profile frameProfile;
  std::shared_ptr<const Data> frame;
  unsigned frameGeneration = 0;
  uint32_t retryAt = 0;
};

void PremierLeague::begin(sfctl::Runtime &controller) {
  runtime = &controller;
  Preferences settings;
  if (runtime->openAppSettings(settings, true) && settings.getBytesLength("profile") == sizeof profile)
    settings.getBytes("profile", &profile, sizeof profile);
  registerEntities();
  if (xTaskCreate([](void *data) { static_cast<PremierLeague *>(data)->worker(); }, "epl-data", 10240, this,
                  tskIDLE_PRIORITY + 1, nullptr) != pdPASS)
    Serial.println("Could not start Premier League fetch task");
}

bool PremierLeague::configure(JsonObjectConst input) {
  std::lock_guard<std::mutex> guard(lock);
  Profile next = profile;
  if (!choose(input["mode"], MODE_NAMES, next.mode) || !choose(input["stat"], STAT_NAMES, next.stat) ||
      !copyText(input, "apiKey", next.token, sizeof next.token) ||
      !copyText(input, "highlight", next.highlight, sizeof next.highlight) ||
      (next.highlight[0] && !onDrum(next.highlight, false, 1)) ||
      (!input["paused"].isUnbound() && !input["paused"].is<bool>())) return false;
  Preferences settings;
  if (!runtime->openAppSettings(settings) || settings.putBytes("profile", &next, sizeof next) != sizeof next)
    return false;
  profile = next;
  if (input["paused"].is<bool>()) runtime->pauseAutomaticUpdates(input["paused"]);
  ++change;
  return true;
}

void PremierLeague::settings(JsonObject out) {
  std::lock_guard<std::mutex> guard(lock);
  out["mode"] = MODE_NAMES[unsigned(profile.mode)];
  out["stat"] = STAT_NAMES[unsigned(profile.stat)];
  out["highlight"] = profile.highlight;
  out["keyConfigured"] = profile.token[0] != 0;
  out["paused"] = runtime->automaticUpdatesPaused();
  out["sourceOk"] = sourceOk.load();
}

bool PremierLeague::webRequest(const char *route, bool write, JsonObjectConst input, JsonObject output) {
  if (strcmp(route, "settings") || (write && !configure(input))) return false;
  settings(output);
  return true;
}

bool PremierLeague::consoleCommand(const std::string &line) {
  if (line == "epl") {
    JsonDocument document;
    settings(document.to<JsonObject>());
    serializeJson(document, Serial);
    Serial.println();
    return true;
  }
  if (line.compare(0, 8, "epl set ") != 0) return false;
  JsonDocument document;
  if (deserializeJson(document, line.c_str() + 8) || !document.is<JsonObject>() || !configure(document.as<JsonObjectConst>()))
    Serial.println("Invalid EPL settings or settings could not be saved");
  else Serial.println("EPL settings saved");
  return true;
}

void PremierLeague::registerEntities() {
  using sfctl::ha::Type;
  auto &ha = runtime->ha();
  auto setOption = [this](const char *key, const std::string &value) {
    JsonDocument next;
    next[key] = value;
    configure(next.as<JsonObjectConst>());
  };
  JsonDocument options;
  auto list = options["options"].to<JsonArray>();
  for (auto name : MODE_NAMES) list.add(name);
  ha.add(Type::select, "epl_mode", "Premier League mode", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return MODE_NAMES[unsigned(profile.mode)];
  }, [setOption](const std::string &mode) { setOption("mode", mode); }, options.as<JsonObjectConst>());
  options.clear();
  list = options["options"].to<JsonArray>();
  for (auto name : STAT_NAMES) list.add(name);
  ha.add(Type::select, "epl_stat", "Premier League table stat", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return STAT_NAMES[unsigned(profile.stat)];
  }, [setOption](const std::string &stat) { setOption("stat", stat); }, options.as<JsonObjectConst>());
  options.clear();
  list = options["options"].to<JsonArray>();
  list.add("None");
  for (const char *club : drums::name) {
    if (!strcmp(club, "OPPONENT")) break;
    if (*club) list.add(club);
  }
  ha.add(Type::select, "epl_highlight", "Highlight team", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return profile.highlight[0] ? profile.highlight : "None";
  }, [setOption](const std::string &club) { setOption("highlight", club == "None" ? "" : club); },
  options.as<JsonObjectConst>());
  ha.add(Type::binarySensor, "epl_source", "Football data source OK", [this] { return sourceOk.load() ? "ON" : "OFF"; });
  ha.add(Type::sensor, "epl_games_live", "Games live", [this] { return std::to_string(liveGames.load()); });
  options.clear();
  options["device_class"] = "timestamp";
  ha.add(Type::sensor, "epl_next_update", "Next football data update", [this] {
    const time_t epoch = nextUpdate.load();
    std::tm timestamp{};
    char text[30];
    if (!epoch || !gmtime_r(&epoch, &timestamp) || !strftime(text, sizeof text, "%FT%TZ", &timestamp))
      return std::string("None");
    return std::string(text);
  }, {}, options.as<JsonObjectConst>());
}

void PremierLeague::worker() {
  Data cache;
  std::string key;
  time_t nextStandings = 0, nextMatches = 0, pausedUntil = 0;
  bool tableOk = false, matchesOk = false;
  for (;;) {
    const auto clock = runtime->clock();
    std::string active;
    {
      std::lock_guard<std::mutex> guard(lock);
      active = profile.token;
    }
    if (active != key) {
      key = std::move(active);
      nextStandings = nextMatches = pausedUntil = 0;
      tableOk = matchesOk = false;
    }
    if (key.empty() || !runtime->networkUp() || !clock.synced) {
      sourceOk.store(false);
      nextUpdate.store(0);
      vTaskDelay(pdMS_TO_TICKS(1000));
      continue;
    }
    bool changed = false;
    if (clock.epoch >= pausedUntil && clock.epoch >= nextMatches) {
      const auto result = source.matches(key.c_str(), clock.epoch, cache);
      matchesOk = result.ok;
      changed |= result.ok;
      const auto next = std::find_if(cache.matches.begin(), cache.matches.end(), [](const Match &match) {
        return match.status == "TIMED" || match.status == "SCHEDULED";
      });
      char window[24]{};
      const time_t horizon = clock.epoch + 1800;
      std::tm utc{};
      if (gmtime_r(&horizon, &utc)) strftime(window, sizeof window, "%FT%TZ", &utc);
      const bool starting = next != cache.matches.end() && next->utc <= window;
      nextMatches = clock.epoch + (result.ok && (gamesLive(cache) || starting) ? 60 : 300);
      if (result.retrySeconds) pausedUntil = clock.epoch + result.retrySeconds;
    }
    if (clock.epoch >= pausedUntil && clock.epoch >= nextStandings) {
      const auto result = source.standings(key.c_str(), cache);
      tableOk = result.ok;
      changed |= result.ok;
      nextStandings = clock.epoch + (result.ok ? STANDINGS_SECONDS : 300);
      if (result.retrySeconds) pausedUntil = clock.epoch + result.retrySeconds;
    }
    if (changed) {
      if (std::any_of(cache.standings.begin(), cache.standings.end(), [](const Standing &row) { return row.club.empty(); }) ||
          std::any_of(cache.matches.begin(), cache.matches.end(), [](const Match &game) { return game.home.empty() || game.away.empty(); }))
        Serial.println("EPL: unrecognized team left blank");
      auto updated = std::make_shared<const Data>(cache);
      {
        std::lock_guard<std::mutex> guard(lock);
        published = std::move(updated);
        ++change;
      }
      liveGames.store(gamesLive(cache));
    }
    sourceOk.store(tableOk && matchesOk);
    nextUpdate.store(std::max(pausedUntil, std::min(nextStandings, nextMatches)));
    vTaskDelay(pdMS_TO_TICKS(1000));
  }
}

void PremierLeague::loop() {
  if (!runtime->rows() || runtime->busy()) return;
  const uint32_t now = millis();
  if (!frame) {
    if (retryAt && int32_t(now - retryAt) < 0) return;
    const unsigned generation = change.load();
    if (generation == painted && !retryAt && now - rotateAt < PAGE_MS) return;
    std::unique_lock<std::mutex> guard(lock, std::try_to_lock);
    if (!guard.owns_lock()) return;
    const auto nextMode = displayMode(profile.mode, *published);
    if (shown.load() != unsigned(nextMode)) page = 0;
    else if (generation == painted && !retryAt) {
      if (nextMode == Mode::table && published->standings.size() < runtime->rows()) return;
      ++page;
    }
    frameGeneration = generation;
    frameProfile = profile;
    frame = published;
    nextRow = 1;
    shown.store(unsigned(displayMode(frameProfile.mode, *frame)));
  }
  if (nextRow && nextRow <= runtime->rows()) {
    const auto targets = renderRow(*frame, frameProfile.mode, frameProfile.stat, nextRow, runtime->rows(),
                                   page, frameProfile.highlight);
    for (unsigned col = 1; col <= targets.size() && col <= runtime->columns(); ++col) {
      if (runtime->setCell(nextRow, col, targets[col - 1]) == sfctl::CellError::unknownItem)
        runtime->setCell(nextRow, col, "");
    }
    nextRow = nextRow == runtime->rows() ? 0 : nextRow + 1;
    return;
  }
  if (runtime->commit()) {
    painted = frameGeneration;
    rotateAt = now;
    retryAt = 0;
    frame.reset();
  }
}

void PremierLeague::onCommitDone(const sfctl::CommitResult &result) {
  if (result.ok()) return;
  retryAt = millis() + 15000;
}

PremierLeague app;
sfctl::Runtime controller;

}  // namespace
}  // namespace epl

void setup() { epl::controller.begin(&epl::app); }
void loop() { epl::controller.loop(); }
