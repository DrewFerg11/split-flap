#include "runtime.h"
#include "drums.h"
#include "league.h"
#include "source.h"
#include "starter_board.h"
#include "teams.h"

#include <Arduino.h>
#include <algorithm>
#include <initializer_list>
#include <cstddef>
#include <atomic>
#include <memory>
#include <mutex>

namespace epl {
namespace {

struct Profile {
  Mode mode = Mode::automatic;
  Stat stat = Stat::points;
  char highlight[20]{};  // a club flap, "" for none
  // Added after the first release: a profile saved before them is shorter and still loads.
  bool header = true;    // row 1 is the header row (header drums); false: club drums like the rest
  char game[48]{};       // live mode: the one game to show, as "HOME v AWAY"; "" for every game
  uint8_t minuteStep = 1;  // live mode: the minute moves in steps of 1, 5 or 10
};

constexpr const char *ALL_GAMES = "All games";
constexpr const char *MINUTE_STEPS[] = {"every minute", "every 5 minutes", "every 10 minutes"};
constexpr const char *PULSE = "https://sdp-prem-prod.premier-league-prod.pulselive.com/api";
constexpr const char *ESPN = "https://site.api.espn.com/apis";

// Polling from data-sources.md: games every 15 s during a match window, the table every 5 min while games
// are on and a few times a day otherwise.
constexpr time_t LIVE_SECONDS = 15;
constexpr time_t CARDS_SECONDS = 30;
constexpr time_t TABLE_LIVE_SECONDS = 300;
constexpr time_t TABLE_SECONDS = 3 * 3600;
constexpr time_t SCHEDULE_SECONDS = 3 * 3600;
constexpr time_t RETRY_SECONDS = 60;
constexpr time_t REFRESHING_SECONDS = 20;  // the CDN was refreshing its copy: ask again shortly
constexpr time_t PROBE_SECONDS = 600;  // while on ESPN, how often to try premierleague.com again
constexpr unsigned FALLBACK_AFTER = 3;  // failed premierleague.com fetches in a row before using ESPN

constexpr uint32_t PAGE_MS = 30000;
constexpr uint32_t REFRESH_MS = 5000;     // re-render to start and end GOAL! flashes
constexpr uint32_t RESEND_MS = 600000;    // resend every cell now and then, in case something else moved one
constexpr uint32_t RETRY_MS = 15000;

const char *const SOURCES[] = {"none", "premierleague.com", "ESPN"};
// Never equal to a flap, so a cell holding it is always sent.
const Row UNKNOWN = {"\x01", "\x01", "\x01"};
enum class Source : uint8_t { none, pulse, espn };

bool copyText(JsonObjectConst input, const char *key, char *out, size_t capacity) {
  if (input[key].isUnbound()) return true;
  const auto value = input[key].as<JsonString>();
  if (value.isNull() || value.size() >= capacity || strlen(value.c_str()) != value.size()) return false;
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

uint16_t teamFor(const char *flap) {
  for (const auto &team : TEAMS) if (!strcmp(team.flap, flap)) return team.premierLeague;
  return 0;
}

std::string timestamp(time_t epoch) {
  std::tm utc{};
  char text[30];
  if (!epoch || !gmtime_r(&epoch, &utc) || !strftime(text, sizeof text, "%FT%TZ", &utc)) return "None";
  return text;
}

class PremierLeague final : public sfctl::App {
 public:
  const char *name() const override { return "epl"; }
  const char *title() const override { return "Premier League"; }
  bool hasWebSettings() const override { return true; }
  const char *webMode() const override { return MODE_NAMES[shownMode.load()]; }
  const char *starterBoard() const override { return STARTER_BOARD; }
  void begin(sfctl::Runtime &controller) override;
  void loop() override;
  bool webRequest(const char *route, bool write, JsonObjectConst input, JsonObject output) override;
  void onCommitDone(const sfctl::CommitResult &result) override;

 private:
  bool configure(JsonObjectConst input);
  void settings(JsonObject out);
  void registerEntities();
  void worker();
  bool poll(Data &cache, time_t now);
  Fetch get(const char *url, Feed feed, Data &cache, time_t now, bool *changed);

  sfctl::Runtime *runtime = nullptr;
  std::mutex lock;
  Profile profile;
  std::shared_ptr<const Data> published = std::make_shared<Data>();
  std::atomic<unsigned> change{1};
  std::atomic<unsigned> shownMode{0};
  std::atomic<unsigned> liveGames{0};
  std::atomic<uint8_t> source{0};
  std::atomic<time_t> updatedAt{0};

  // Worker state
  time_t nextTable = 0, nextSchedule = 0, nextLive = 0, nextCards = 0, nextProbe = 0, pausedUntil = 0;
  unsigned pulseFailures = 0;
  bool warned = false;

  // Paint state, on the app task
  std::vector<Row> frame, shown, pending;
  uint16_t nextRow = 0;
  bool staged = false;
  unsigned painted = 0, page = 0;
  Mode lastMode = Mode::automatic;
  uint32_t renderedAt = 0, pageAt = 0, resentAt = 0, retryAt = 0, ranAt = 0;
};

void PremierLeague::begin(sfctl::Runtime &controller) {
  runtime = &controller;
  Preferences settings;
  if (runtime->openAppSettings(settings, true)) {
    const size_t stored = settings.getBytesLength("profile");
    if (stored == sizeof profile || stored == offsetof(Profile, header)) settings.getBytes("profile", &profile, stored);
  }
  registerEntities();
  if (xTaskCreate([](void *data) { static_cast<PremierLeague *>(data)->worker(); }, "epl-data", 12288, this,
                  tskIDLE_PRIORITY + 1, nullptr) != pdPASS)
    Serial.println("EPL: could not start the fetch task");
}

bool PremierLeague::configure(JsonObjectConst input) {
  std::lock_guard<std::mutex> guard(lock);
  Profile next = profile;
  if (!choose(input["mode"], MODE_NAMES, next.mode) || !choose(input["stat"], STAT_NAMES, next.stat) ||
      !copyText(input, "highlight", next.highlight, sizeof next.highlight) ||
      (next.highlight[0] && !teamFor(next.highlight)) ||
      (!input["paused"].isUnbound() && !input["paused"].is<bool>()) ||
      (!input["header"].isUnbound() && !input["header"].is<bool>()) ||
      !copyText(input, "game", next.game, sizeof next.game) ||
      (!input["minuteStep"].isUnbound() && !(input["minuteStep"] == 1 || input["minuteStep"] == 5 ||
                                              input["minuteStep"] == 10))) return false;
  if (!input["minuteStep"].isUnbound()) next.minuteStep = input["minuteStep"];
  if (input["header"].is<bool>()) next.header = input["header"];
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
  out["header"] = profile.header;
  out["game"] = profile.game;
  out["minuteStep"] = profile.minuteStep;
  out["paused"] = runtime->automaticUpdatesPaused();
  out["source"] = SOURCES[source.load()];
  out["updated"] = timestamp(updatedAt.load());
  out["gamesLive"] = liveGames.load();
}

bool PremierLeague::webRequest(const char *route, bool write, JsonObjectConst input, JsonObject output) {
  if (!strcmp(route, "log") && !write) {   // the match log, newest first
    std::shared_ptr<const Data> data;
    {
      std::lock_guard<std::mutex> guard(lock);
      data = published;
    }
    auto lines = output["log"].to<JsonArray>();
    if (data)
      for (auto line = data->log.rbegin(); line != data->log.rend(); ++line) {
        auto item = lines.add<JsonObject>();
        item["at"] = timestamp(line->at);
        item["text"] = line->text;
      }
    return true;
  }
  if (strcmp(route, "settings") || (write && !configure(input))) return false;
  settings(output);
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
  // App page hints: the group a control sits in, and the modes it applies to (hidden in the others).
  const char *SHOWS = "What the board shows";
  auto when = [&options](std::initializer_list<const char *> modes) {
    auto list = options["when"]["epl_mode"].to<JsonArray>();
    for (auto mode : modes) list.add(mode);
  };
  options["section"] = SHOWS;
  options["help"] = "What the board shows.";
  auto modeHelp = options["optionHelp"].to<JsonObject>();
  modeHelp["auto"] = "Live from 15 minutes before a kick-off until about 30 minutes after the last whistle; the "
                     "table the rest of the time.";
  modeHelp["table"] = "The league table, a club per row with the stat below; a page at a time when there are "
                      "more clubs than rows.";
  modeHelp["live"] = "Today's games: the status and minute, then each club with its goals. Goals and cards flash "
                     "as they happen; one game chosen below fills spare rows with its events.";
  modeHelp["results"] = "Final scores from the latest matchweek, two rows a game.";
  modeHelp["fixtures"] = "Games still to play, by day: the home club with the kick-off time, then the away club.";
  ha.add(Type::select, "epl_mode", "Premier League mode", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return MODE_NAMES[unsigned(profile.mode)];
  }, [setOption](const std::string &mode) { setOption("mode", mode); }, options.as<JsonObjectConst>());
  options.clear();
  list = options["options"].to<JsonArray>();
  for (auto name : STAT_NAMES) list.add(name);
  options["section"] = SHOWS;
  when({"auto", "table"});
  options["help"] = "The number beside each club.";
  auto statHelp = options["optionHelp"].to<JsonObject>();
  statHelp["points"] = "Points.";
  statHelp["gd"] = "Goal difference.";
  statHelp["gf"] = "Goals for.";
  statHelp["ga"] = "Goals against.";
  statHelp["played"] = "Games played.";
  ha.add(Type::select, "epl_stat", "Premier League table stat", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return STAT_NAMES[unsigned(profile.stat)];
  }, [setOption](const std::string &stat) { setOption("stat", stat); }, options.as<JsonObjectConst>());
  options.clear();
  list = options["options"].to<JsonArray>();
  list.add("None");
  for (const auto &team : TEAMS) list.add(team.flap);
  options["section"] = "Your club";
  options["help"] = "Its row gets the star flap on the left digit wherever that digit is blank.";
  ha.add(Type::select, "epl_highlight", "Highlight team", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return profile.highlight[0] ? profile.highlight : "None";
  }, [setOption](const std::string &club) { setOption("highlight", club == "None" ? "" : club); },
  options.as<JsonObjectConst>());
  options.clear();
  options["options"].to<JsonArray>().add(ALL_GAMES);
  options["section"] = SHOWS;
  when({"auto", "live"});
  options["help"] = "One of today's games (finished, in play or to come), or all of them a page at a time.";
  ha.add(Type::select, "epl_game", "Today's game", [this] {
    // What the board shows: a saved game that isn't today's has dropped out of the choices, and the renderer
    // shows every game, so report All games (the same rule as the renderer, todaysGameHome).
    std::lock_guard<std::mutex> guard(lock);
    const auto clock = runtime->clock();
    if (!profile.game[0] || !published || !todaysGameHome(*published, clock.synced ? clock.epoch : 0, profile.game))
      return std::string(ALL_GAMES);
    return std::string(profile.game);
  }, [setOption](const std::string &game) { setOption("game", game == ALL_GAMES ? "" : game); },
  options.as<JsonObjectConst>());
  ha.dynamicOptions("epl_game", [this] {
    std::vector<std::string> games{ALL_GAMES};
    std::unique_lock<std::mutex> guard(lock, std::try_to_lock);
    if (!guard.owns_lock()) return std::vector<std::string>{};   // busy: keep the list it has
    if (!published) return games;
    const auto data = published;
    guard.unlock();
    const auto clock = runtime->clock();
    for (auto &label : todaysGameLabels(*data, clock.synced ? clock.epoch : 0)) games.push_back(std::move(label));
    return games;
  });
  options.clear();
  for (auto label : MINUTE_STEPS) options["options"].add(label);
  options["section"] = SHOWS;
  when({"auto", "live"});
  options["help"] = "How often the minute moves. Goals, cards and status changes still show straight away.";
  ha.add(Type::select, "epl_minute_step", "Minute updates", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return std::string(MINUTE_STEPS[profile.minuteStep == 10 ? 2 : profile.minuteStep == 5 ? 1 : 0]);
  }, [this](const std::string &label) {
    JsonDocument next;
    next["minuteStep"] = label == MINUTE_STEPS[2] ? 10 : label == MINUTE_STEPS[1] ? 5 : 1;
    configure(next.as<JsonObjectConst>());
  }, options.as<JsonObjectConst>());
  options.clear();
  options["section"] = "Board setup";
  options["help"] = "On when row 1 has the header drums (PREMIER LEAGUE, LIVE...); off when every row shows a club.";
  ha.add(Type::toggle, "epl_header", "Header row", [this] {
    std::lock_guard<std::mutex> guard(lock);
    return profile.header ? "ON" : "OFF";
  }, [this](const std::string &value) {
    JsonDocument next;
    next["header"] = value == "ON";
    configure(next.as<JsonObjectConst>());
  }, options.as<JsonObjectConst>());
  options.clear();
  options["help"] = "premierleague.com, or ESPN while premierleague.com is failing.";
  ha.add(Type::sensor, "epl_source", "Football data source", [this] { return SOURCES[source.load()]; }, {},
         options.as<JsonObjectConst>());
  options["help"] = "Games in progress now.";
  ha.add(Type::sensor, "epl_games_live", "Games live", [this] { return std::to_string(liveGames.load()); }, {},
         options.as<JsonObjectConst>());
  options.clear();
  options["device_class"] = "timestamp";
  options["help"] = "The last successful fetch. Live games refresh every 15 s, the table every few minutes.";
  ha.add(Type::sensor, "epl_updated", "Football data updated", [this] { return timestamp(updatedAt.load()); }, {},
         options.as<JsonObjectConst>());
}

Fetch PremierLeague::get(const char *url, Feed feed, Data &cache, time_t now, bool *changed) {
  Matches games;
  Data table;
  table.week = cache.week;
  table.season = cache.season;
  const auto result = fetch(url, feed, table, games);
  // A rate limit on the optional ESPN cards request backs off that request only (nextCards), not every feed.
  if (result.retrySeconds && feed != Feed::espnCards) pausedUntil = std::max(pausedUntil, now + time_t(result.retrySeconds));
  if (!result.ok) {
    if (!result.refreshing) Serial.printf("EPL: %s %s\n", result.stale ? "stale copy from" : "fetch failed:", url);
    return result;
  }
  if (feed == Feed::espnCards) {
    *changed |= mergeCards(cache, games, now, "ESPN");
    return result;
  }
  if (feed == Feed::pulseStandings || feed == Feed::espnStandings) {
    cache.standings = std::move(table.standings);
    cache.week = table.week;
    cache.season = table.season;
    cache.tableLive = table.tableLive;
    *changed = true;
  } else {
    const auto whistles = std::count_if(cache.matches.begin(), cache.matches.end(),
                                        [](const Match &match) { return match.phase == Phase::fullTime; });
    *changed |= merge(cache, games, now, feed == Feed::pulseMatches ? "premierleague.com" : "ESPN");
    // A full-time whistle moves the table and the results: fetch both soon.
    if (std::count_if(cache.matches.begin(), cache.matches.end(),
                      [](const Match &match) { return match.phase == Phase::fullTime; }) > whistles)
      nextTable = std::min(nextTable, now + RETRY_SECONDS);
  }
  return result;
}

// One pass of the schedule. Returns true when the cache changed.
bool PremierLeague::poll(Data &cache, time_t now) {
  bool changed = false, refreshing = false;
  if (now < pausedUntil) return false;
  if (!cache.season) cache.season = seasonFor(now);
  const bool window = matchWindow(cache, now);
  const bool espn = pulseFailures >= FALLBACK_AFTER && now < nextProbe;
  auto pulse = [&](const char *url, Feed feed) {
    const auto result = get(url, feed, cache, now, &changed);
    if (result.ok) {
      if (pulseFailures >= FALLBACK_AFTER) Serial.println("EPL: back on premierleague.com");
      pulseFailures = 0;
      source.store(uint8_t(Source::pulse));
    } else if (result.refreshing) {
      refreshing = true;
    } else if (++pulseFailures == FALLBACK_AFTER || (pulseFailures > FALLBACK_AFTER && now >= nextProbe)) {
      Serial.println("EPL: premierleague.com is failing; using ESPN");
      nextProbe = now + PROBE_SECONDS;
    }
    return result.ok;
  };
  auto fallback = [&](const char *url, Feed feed) {
    const auto result = get(url, feed, cache, now, &changed);
    if (result.ok) source.store(uint8_t(Source::espn));
    refreshing |= result.refreshing;
    return result.ok;
  };
  auto retry = [&] { return refreshing ? REFRESHING_SECONDS : RETRY_SECONDS; };
  char url[200];

  if (now >= nextTable) {
    bool ok;
    if (espn) {
      snprintf(url, sizeof url, "%s/v2/sports/soccer/eng.1/standings", ESPN);
      ok = fallback(url, Feed::espnStandings);
    } else {
      snprintf(url, sizeof url, "%s/v5/competitions/8/seasons/%d/standings", PULSE, cache.season);
      ok = pulse(url, Feed::pulseStandings);
    }
    nextTable = now + (!ok ? retry() : window ? TABLE_LIVE_SECONDS : TABLE_SECONDS);
  }

  // Fixtures and results. Upcoming games are listed by period, in kick-off order, which also finds a
  // game moved out of its matchweek. The current and next matchweeks add any game already in progress
  // (after a restart, say). ESPN has no such lists; the last fixtures stay until premierleague.com is back.
  if (now >= nextSchedule && !espn) {
    snprintf(url, sizeof url, "%s/v2/matches?competition=8&season=%d&period=PreMatch&_limit=20", PULSE, cache.season);
    bool ok = pulse(url, Feed::pulseMatches);
    snprintf(url, sizeof url, "%s/v2/matches?competition=8&season=%d&period=FullTime&_sort=kickoff:desc&_limit=10",
             PULSE, cache.season);
    ok = pulse(url, Feed::pulseMatches) && ok;
    for (int week = std::max(cache.week, 1); cache.week && week <= std::min(cache.week + 1, 38); ++week) {
      snprintf(url, sizeof url, "%s/v2/matches?competition=8&season=%d&matchweek=%d&_limit=50", PULSE,
               cache.season, week);
      ok = pulse(url, Feed::pulseMatches) && ok;
    }
    nextSchedule = now + (ok ? SCHEDULE_SECONDS : retry());
  }

  // Live games: the matchweek list, not the single-match endpoint, which the CDN served up to 30 s old.
  if (window && now >= nextLive) {
    if (espn) {
      snprintf(url, sizeof url, "%s/site/v2/sports/soccer/eng.1/scoreboard", ESPN);
      fallback(url, Feed::espnMatches);
    } else {
      std::vector<int> weeks;
      for (const auto &match : cache.matches) {
        const bool active = inPlay(match) || (match.phase == Phase::scheduled && match.kickoff - 15 * 60 <= now &&
                                              now < match.kickoff + 3 * 3600);
        if (active && match.week && std::find(weeks.begin(), weeks.end(), match.week) == weeks.end())
          weeks.push_back(match.week);
      }
      for (const int week : weeks) {
        snprintf(url, sizeof url, "%s/v2/matches?competition=8&season=%d&matchweek=%d&_limit=50", PULSE,
                 cache.season, week);
        pulse(url, Feed::pulseMatches);
      }
    }
    nextLive = now + LIVE_SECONDS;
  }
  // Yellow cards: premierleague.com's match list has none, so ESPN's scoreboard supplies them (on ESPN they
  // already come with the games).
  if (window && !espn && now >= nextCards) {
    snprintf(url, sizeof url, "%s/site/v2/sports/soccer/eng.1/scoreboard", ESPN);
    const auto result = get(url, Feed::espnCards, cache, now, &changed);
    nextCards = now + std::max<time_t>(result.ok ? CARDS_SECONDS : RETRY_SECONDS, time_t(result.retrySeconds));
  }
  return changed;
}

void PremierLeague::worker() {
  Data cache;
  for (;;) {
    const auto clock = runtime->clock();
    if (!runtime->networkUp() || !clock.synced) {
      vTaskDelay(pdMS_TO_TICKS(1000));
      continue;
    }
    if (poll(cache, clock.epoch)) {
      prune(cache, clock.epoch);
      const bool unknown =
          std::any_of(cache.standings.begin(), cache.standings.end(), [](const Standing &row) { return !*flapName(row.team); }) ||
          std::any_of(cache.matches.begin(), cache.matches.end(), [](const Match &game) { return !*flapName(game.home) || !*flapName(game.away); });
      if (unknown && !warned) Serial.println("EPL: a club without a name flap is left blank; update teams.h and the flaps");
      warned = unknown;
      auto updated = std::make_shared<const Data>(cache);
      {
        std::lock_guard<std::mutex> guard(lock);
        published = std::move(updated);
        ++change;
      }
      updatedAt.store(clock.epoch);
    }
    liveGames.store(gamesLive(cache));
    vTaskDelay(pdMS_TO_TICKS(1000));
  }
}

void PremierLeague::loop() {
  const uint32_t now = millis();
  // The runtime skips this while paused or with the bus off; the board may have been changed by hand
  // meanwhile, so start over and send every cell.
  const bool resumed = now - ranAt > 2000;
  ranAt = now;
  const uint16_t rows = runtime->rows();
  if (!rows || runtime->busy()) return;
  if (resumed) {
    shown.clear();
    staged = false;
  }
  if (retryAt && int32_t(now - retryAt) < 0) return;

  if (!staged) {
    const unsigned generation = change.load();
    if (generation == painted && now - renderedAt < REFRESH_MS && !retryAt) return;
    std::unique_lock<std::mutex> guard(lock, std::try_to_lock);
    if (!guard.owns_lock()) return;
    const Profile current = profile;
    const auto data = published;
    guard.unlock();

    const auto clock = runtime->clock();
    const time_t epoch = clock.synced ? clock.epoch : 0;
    const Mode mode = displayMode(current.mode, *data, epoch);
    if (mode != lastMode) { page = 0; pageAt = now; lastMode = mode; }
    else if (now - pageAt >= PAGE_MS) { ++page; pageAt = now; }
    unsigned pages = 1;
    frame = render(*data, {current.mode, current.stat, teamFor(current.highlight), page, epoch, current.header,
                            current.game[0] ? todaysGameHome(*data, epoch, current.game) : uint16_t(0),
                            int(current.minuteStep)}, rows, &pages);
    page %= pages;
    shownMode.store(unsigned(mode));
    if (now - resentAt >= RESEND_MS || shown.size() != rows) { shown.assign(rows, UNKNOWN); resentAt = now; }
    painted = generation;
    renderedAt = now;
    retryAt = 0;
    nextRow = 1;
    staged = true;
    pending = shown;
    return;
  }

  // Stage one row per tick, and only the cells that differ from the board.
  if (nextRow && nextRow <= rows) {
    auto &target = frame[nextRow - 1];
    for (unsigned col = 1; col <= target.size() && col <= runtime->columns(); ++col) {
      auto &item = target[col - 1];
      if (item == shown[nextRow - 1][col - 1]) continue;
      if (runtime->setCell(nextRow, col, item) == sfctl::CellError::unknownItem) {
        item.clear();
        runtime->setCell(nextRow, col, item);
      }
      pending[nextRow - 1][col - 1] = item;
    }
    nextRow = nextRow == rows ? 0 : nextRow + 1;
    return;
  }
  if (pending == shown || runtime->commit()) {
    staged = false;
  }
}

void PremierLeague::onCommitDone(const sfctl::CommitResult &result) {
  if (result.ok()) {
    shown = pending;
    return;
  }
  shown.assign(shown.size(), UNKNOWN);  // resend every cell on the next try
  retryAt = millis() + RETRY_MS;
}

PremierLeague app;
sfctl::Runtime controller;

}  // namespace
}  // namespace epl

void setup() { epl::controller.begin(&epl::app); }
void loop() { epl::controller.loop(); }
