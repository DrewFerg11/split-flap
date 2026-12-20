// Reads the premierleague.com backend and ESPN into the display's model. Both are undocumented website
// backends (data-sources.md): every field is checked, and a response that doesn't parse leaves the last
// good data in place.
#include "league.h"
#include "teams.h"

#include <algorithm>
#include <cstdlib>
#include <cstring>

namespace epl {
namespace {

bool leapYear(int year) { return year % 4 == 0 && (year % 100 != 0 || year % 400 == 0); }

// timegm() for the fields used here; newlib on the ESP32 doesn't provide it.
bool utcEpoch(int year, int month, int day, int hour, int minute, int second, time_t &epoch) {
  if (year < 1970 || year >= 2100 || month < 1 || month > 12 || hour < 0 || hour > 23 || minute < 0 ||
      minute > 59 || second < 0 || second > 59) return false;
  const int monthDays[] = {31, 28 + int(leapYear(year)), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
  if (day < 1 || day > monthDays[month - 1]) return false;
  int64_t days = day - 1;
  for (int y = 1970; y < year; ++y) days += 365 + int(leapYear(y));
  for (int m = 1; m < month; ++m) days += monthDays[m - 1];
  const int64_t seconds = days * 86400 + hour * 3600 + minute * 60 + second;
  epoch = static_cast<time_t>(seconds);
  return int64_t(epoch) == seconds;
}

// The team ID as a number; the sources send it as a string.
unsigned number(JsonVariantConst value) {
  if (value.is<unsigned>()) return value.as<unsigned>();
  const char *text = value.as<const char *>();
  if (!text || !*text) return 0;
  char *end = nullptr;
  const unsigned long parsed = strtoul(text, &end, 10);
  return *end || parsed > 65535 ? 0 : unsigned(parsed);
}

int count(JsonVariantConst value) {
  if (value.is<int>()) return value.as<int>();
  const char *text = value.as<const char *>();
  if (!text || !*text) return -1;
  char *end = nullptr;
  const long parsed = strtol(text, &end, 10);
  return *end || parsed < 0 || parsed > 999 ? -1 : int(parsed);
}

// Only PreMatch, FirstHalf, SecondHalf, FullTime and an undocumented "Live" were seen in the
// 2026-12 tests. The other names are unconfirmed; any value not listed reads as unknown, which
// leaves the game as it was.
Phase pulsePhase(const char *period) {
  struct Name { const char *text; Phase phase; };
  static constexpr Name names[] = {
    {"PreMatch", Phase::scheduled},     {"FirstHalf", Phase::firstHalf},       {"HalfTime", Phase::halfTime},
    {"SecondHalf", Phase::secondHalf},  {"ExtraFirstHalf", Phase::extraTime},  {"ExtraHalfTime", Phase::extraTime},
    {"ExtraSecondHalf", Phase::extraTime}, {"ExtraTime", Phase::extraTime},   {"ShootOut", Phase::penalties},
    {"PenaltyShootout", Phase::penalties}, {"FullTime", Phase::fullTime},     {"Postponed", Phase::postponed},
    {"Abandoned", Phase::postponed},    {"Cancelled", Phase::postponed},
  };
  if (period) for (auto name : names) if (!strcmp(period, name.text)) return name.phase;
  return Phase::unknown;
}

// ESPN's status name, with status.period for the in-progress names (STATUS_IN_PROGRESS flips with
// STATUS_SECOND_HALF between CDN nodes, so the period decides the half).
Phase espnPhase(const char *name, int period) {
  if (!name) return Phase::unknown;
  if (!strcmp(name, "STATUS_SCHEDULED")) return Phase::scheduled;
  if (!strcmp(name, "STATUS_HALFTIME")) return Phase::halfTime;
  if (!strcmp(name, "STATUS_FIRST_HALF") || !strcmp(name, "STATUS_SECOND_HALF") ||
      !strcmp(name, "STATUS_IN_PROGRESS") || !strcmp(name, "STATUS_OVERTIME") ||
      !strcmp(name, "STATUS_END_OF_REGULATION") || !strcmp(name, "STATUS_SHOOTOUT")) {
    if (!strcmp(name, "STATUS_SHOOTOUT") || period >= 5) return Phase::penalties;
    if (period >= 3 || !strcmp(name, "STATUS_OVERTIME") || !strcmp(name, "STATUS_END_OF_REGULATION"))
      return Phase::extraTime;
    if (period == 2) return Phase::secondHalf;
    if (period == 1) return Phase::firstHalf;
    return Phase::unknown;
  }
  if (!strcmp(name, "STATUS_FULL_TIME") || !strcmp(name, "STATUS_FINAL") || !strcmp(name, "STATUS_FINAL_AET") ||
      !strcmp(name, "STATUS_FINAL_PEN")) return Phase::fullTime;
  if (!strcmp(name, "STATUS_POSTPONED") || !strcmp(name, "STATUS_CANCELED") || !strcmp(name, "STATUS_ABANDONED"))
    return Phase::postponed;
  return Phase::unknown;
}

// "90'+5'" is 95, "67'" is 67.
int espnMinute(const char *clock) {
  if (!clock || !*clock) return -1;
  int total = 0;
  const char *p = clock;
  for (;;) {
    if (*p < '0' || *p > '9') return -1;
    int part = 0;
    while (*p >= '0' && *p <= '9') part = part * 10 + (*p++ - '0');
    total += part;
    if (*p == '\'') ++p;
    if (!*p) break;
    if (*p++ != '+') return -1;
  }
  return total > 0 && total < 200 ? total : -1;
}

// "2026-12-13T14:00Z" or "2026-12-13T14:00:00Z"
bool isoUtc(const char *text, time_t &utc) {
  if (!text) return false;
  int year, month, day, hour, minute, second = 0;
  char zone = 0;
  if (sscanf(text, "%4d-%2d-%2dT%2d:%2d:%2d%c", &year, &month, &day, &hour, &minute, &second, &zone) != 7) {
    second = 0;
    if (sscanf(text, "%4d-%2d-%2dT%2d:%2d%c", &year, &month, &day, &hour, &minute, &zone) != 6) return false;
  }
  return zone == 'Z' && utcEpoch(year, month, day, hour, minute, second, utc);
}

}  // namespace

const char *flapName(uint16_t team) {
  for (const auto &entry : TEAMS) if (entry.premierLeague == team) return entry.flap;
  return "";
}

uint16_t fromEspn(unsigned id) {
  for (const auto &entry : TEAMS) if (entry.espn == id) return entry.premierLeague;
  return 0;
}

int seasonFor(time_t now) {
  std::tm utc{};
  if (!gmtime_r(&now, &utc)) return 0;
  return utc.tm_year + 1900 - (utc.tm_mon < 6 ? 1 : 0);
}

bool pulseKickoff(const char *local, const char *zone, time_t &utc) {
  int year, month, day, hour, minute, second;
  if (!local || !zone || sscanf(local, "%4d-%2d-%2d %2d:%2d:%2d", &year, &month, &day, &hour, &minute, &second) != 6)
    return false;
  int offset;
  if (!strcmp(zone, "GMT")) offset = 0;
  else if (!strcmp(zone, "BST")) offset = 3600;
  else return false;
  if (!utcEpoch(year, month, day, hour, minute, second, utc)) return false;
  utc -= offset;
  return true;
}

JsonDocument pulseFilter(bool standings) {
  JsonDocument filter;
  if (standings) {
    filter["matchweek"] = true;
    filter["live"] = true;
    filter["season"]["id"] = true;
    auto entry = filter["tables"][0]["entries"][0].to<JsonObject>();
    entry["team"]["id"] = true;
    for (auto key : {"position", "played", "points", "goalsFor", "goalsAgainst"}) entry["overall"][key] = true;
  } else {
    auto match = filter["data"][0].to<JsonObject>();
    for (auto key : {"matchWeek", "kickoff", "kickoffTimezone", "period", "clock"}) match[key] = true;
    for (auto side : {"homeTeam", "awayTeam"})
      for (auto key : {"id", "score", "redCards"}) match[side][key] = true;
  }
  return filter;
}

bool readPulseStandings(JsonObjectConst response, Data &out) {
  std::vector<Standing> rows;
  for (JsonObjectConst entry : response["tables"][0]["entries"].as<JsonArrayConst>()) {
    JsonObjectConst overall = entry["overall"];
    const unsigned team = number(entry["team"]["id"]);
    if (rows.size() >= 32 || !team || !overall["position"].is<int>() || !overall["played"].is<int>() ||
        !overall["points"].is<int>() || !overall["goalsFor"].is<int>() || !overall["goalsAgainst"].is<int>())
      return false;
    rows.push_back({uint16_t(team), overall["position"], overall["played"], overall["points"], overall["goalsFor"],
                    overall["goalsAgainst"]});
  }
  if (rows.empty()) return false;
  std::sort(rows.begin(), rows.end(), [](const Standing &a, const Standing &b) { return a.position < b.position; });
  out.standings = std::move(rows);
  out.week = response["matchweek"] | out.week;
  out.tableLive = response["live"] | false;
  if (const int season = int(number(response["season"]["id"]))) out.season = season;
  return true;
}

bool readPulseMatches(JsonObjectConst response, Matches &out) {
  if (!response["data"].is<JsonArrayConst>()) return false;
  Matches games;
  for (JsonObjectConst row : response["data"].as<JsonArrayConst>()) {
    Match game;
    game.home = uint16_t(number(row["homeTeam"]["id"]));
    game.away = uint16_t(number(row["awayTeam"]["id"]));
    if (games.size() >= 100 || !game.home || !game.away ||
        !pulseKickoff(row["kickoff"], row["kickoffTimezone"], game.kickoff)) return false;
    game.week = row["matchWeek"] | 0;
    game.phase = pulsePhase(row["period"]);
    game.minute = count(row["clock"]);
    if (game.phase != Phase::scheduled) {
      game.homeGoals = count(row["homeTeam"]["score"]);
      game.awayGoals = count(row["awayTeam"]["score"]);
    }
    game.homeReds = std::max(0, count(row["homeTeam"]["redCards"]));
    game.awayReds = std::max(0, count(row["awayTeam"]["redCards"]));
    games.push_back(game);
  }
  out = std::move(games);
  return true;
}

JsonDocument espnFilter(bool standings) {
  JsonDocument filter;
  if (standings) {
    auto entry = filter["children"][0]["standings"]["entries"][0].to<JsonObject>();
    entry["team"]["id"] = true;
    entry["stats"][0]["name"] = true;
    entry["stats"][0]["value"] = true;
  } else {
    auto event = filter["events"][0].to<JsonObject>();
    event["date"] = true;
    event["status"]["displayClock"] = true;
    event["status"]["period"] = true;
    event["status"]["type"]["name"] = true;
    auto game = event["competitions"][0].to<JsonObject>();
    game["competitors"][0]["homeAway"] = true;
    game["competitors"][0]["score"] = true;
    game["competitors"][0]["team"]["id"] = true;
    game["details"][0]["redCard"] = true;
    game["details"][0]["yellowCard"] = true;   // yellow-card flaps (readEspnMatches counts them)
    game["details"][0]["team"]["id"] = true;
  }
  return filter;
}

bool readEspnStandings(JsonObjectConst response, Data &out) {
  std::vector<Standing> rows;
  for (JsonObjectConst entry : response["children"][0]["standings"]["entries"].as<JsonArrayConst>()) {
    const uint16_t team = fromEspn(number(entry["team"]["id"]));
    if (rows.size() >= 32 || !team) return false;
    Standing row{team, -1, -1, -1, -1, -1};
    for (JsonObjectConst stat : entry["stats"].as<JsonArrayConst>()) {
      const char *name = stat["name"];
      if (!name || !stat["value"].is<float>()) continue;
      const int value = int(stat["value"].as<float>());
      if (!strcmp(name, "rank")) row.position = value;
      else if (!strcmp(name, "gamesPlayed")) row.played = value;
      else if (!strcmp(name, "points")) row.points = value;
      else if (!strcmp(name, "pointsFor")) row.goalsFor = value;
      else if (!strcmp(name, "pointsAgainst")) row.goalsAgainst = value;
    }
    if (row.position < 1 || row.played < 0 || row.points < -99 || row.goalsFor < 0 || row.goalsAgainst < 0) return false;
    rows.push_back(row);
  }
  if (rows.empty()) return false;
  std::sort(rows.begin(), rows.end(), [](const Standing &a, const Standing &b) { return a.position < b.position; });
  out.standings = std::move(rows);
  out.tableLive = false;
  return true;
}

bool readEspnMatches(JsonObjectConst response, Matches &out) {
  if (!response["events"].is<JsonArrayConst>()) return false;
  Matches games;
  for (JsonObjectConst event : response["events"].as<JsonArrayConst>()) {
    if (games.size() >= 100) return false;
    Match game;
    if (!isoUtc(event["date"], game.kickoff)) return false;
    JsonObjectConst status = event["status"];
    game.phase = espnPhase(status["type"]["name"], status["period"] | 0);
    game.minute = espnMinute(status["displayClock"]);
    JsonObjectConst detail = event["competitions"][0];
    unsigned home = 0, away = 0;
    for (JsonObjectConst side : detail["competitors"].as<JsonArrayConst>()) {
      const unsigned id = number(side["team"]["id"]);
      const int goals = game.phase == Phase::scheduled ? -1 : count(side["score"]);
      if (side["homeAway"] == "home") { home = id; game.homeGoals = goals; }
      else if (side["homeAway"] == "away") { away = id; game.awayGoals = goals; }
    }
    for (JsonObjectConst item : detail["details"].as<JsonArrayConst>()) {
      const bool red = item["redCard"] | false, yellow = item["yellowCard"] | false;
      const unsigned id = number(item["team"]["id"]);
      if (red && id == home) ++game.homeReds;
      else if (red && id == away) ++game.awayReds;
      else if (yellow && id == home) ++game.homeYellows;
      else if (yellow && id == away) ++game.awayYellows;
    }
    game.cardsSeen = true;   // ESPN carries the yellow counts (premierleague.com's games don't)
    game.home = fromEspn(home);
    game.away = fromEspn(away);
    if (!game.home || !game.away) continue;  // a club the name drum doesn't carry
    if (game.phase == Phase::scheduled || game.phase == Phase::postponed) game.minute = -1;
    games.push_back(game);
  }
  out = std::move(games);
  return true;
}

}  // namespace epl
