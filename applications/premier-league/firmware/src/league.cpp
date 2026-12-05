#include "league.h"
#include "drums.h"

#include <algorithm>
#include <cstring>
#include <ctime>

namespace epl {
namespace {

struct Alias { const char *api; const char *drum; };
constexpr Alias aliases[] = {
  {"Arsenal FC", "ARSENAL"}, {"Aston Villa FC", "ASTON VILLA"}, {"AFC Bournemouth", "BOURNEMOUTH"},
  {"Brentford FC", "BRENTFORD"}, {"Brighton & Hove Albion FC", "BRIGHTON"}, {"Chelsea FC", "CHELSEA"},
  {"Coventry City FC", "COVENTRY CITY"}, {"Crystal Palace FC", "CRYSTAL PALACE"}, {"Everton FC", "EVERTON"},
  {"Fulham FC", "FULHAM"}, {"Hull City AFC", "HULL CITY"}, {"Hull City FC", "HULL CITY"},
  {"Ipswich Town FC", "IPSWICH TOWN"}, {"Leeds United FC", "LEEDS UNITED"}, {"Liverpool FC", "LIVERPOOL"},
  {"Manchester City FC", "MAN CITY"}, {"Manchester United FC", "MAN UNITED"}, {"Newcastle United FC", "NEWCASTLE"},
  {"Nottingham Forest FC", "NOTT'M FOREST"}, {"Sunderland AFC", "SUNDERLAND"}, {"Tottenham Hotspur FC", "TOTTENHAM"},
};

bool final(const Match &match) { return match.status == "FINISHED" || match.status == "AWARDED"; }
bool scheduled(const Match &match) { return match.status == "TIMED" || match.status == "SCHEDULED"; }

bool leapYear(int year) {
  return year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
}

bool utcEpoch(const std::tm &date, time_t &epoch) {
  const int year = date.tm_year + 1900;
  if (year < 1970 || year >= 2100 || date.tm_mon < 0 || date.tm_mon >= 12 ||
      date.tm_hour < 0 || date.tm_hour > 23 || date.tm_min < 0 || date.tm_min > 59 ||
      date.tm_sec < 0 || date.tm_sec > 59) return false;
  const int monthDays[] = {31, 28 + int(leapYear(year)), 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
  if (date.tm_mday < 1 || date.tm_mday > monthDays[date.tm_mon]) return false;
  int64_t days = date.tm_mday - 1;
  for (int y = 1970; y < year; ++y) days += 365 + int(leapYear(y));
  for (int month = 0; month < date.tm_mon; ++month) days += monthDays[month];
  const auto seconds = days * 86400 + date.tm_hour * 3600 + date.tm_min * 60 + date.tm_sec;
  epoch = static_cast<time_t>(seconds);
  return int64_t(epoch) == seconds;
}

std::array<std::string, 2> kickoff(const std::string &utc) {
  std::tm parsed{};
  const char *end = strptime(utc.c_str(), "%Y-%m-%dT%H:%M:%SZ", &parsed);
  if (!end || *end) return {};
  time_t when;
  std::tm local{};
  if (!utcEpoch(parsed, when) || !localtime_r(&when, &local)) return {};
  // The physical minute drum carries quarter-hours only.
  if (local.tm_min % 15) return {std::to_string(local.tm_hour), "?"};
  char minute[5];
  snprintf(minute, sizeof minute, ":%02d", local.tm_min);
  return {std::to_string(local.tm_hour), minute};
}

const char *matchStatus(const Match &match) {
  if (final(match)) return "FULL TIME";
  if (match.status == "PAUSED") return "HALF TIME";
  if (match.status == "POSTPONED" || match.status == "CANCELLED" || match.status == "SUSPENDED") return "POSTPONED";
  if (inPlay(match)) {
    if (match.minute < 0) return "";
    return match.minute <= 45 ? "1ST HALF" : match.minute <= 90 ? "2ND HALF" : "EXTRA TIME";
  }
  return "KICK OFF";
}

Row withDigits(const std::string &name, const std::array<std::string, 2> &values) {
  return {name, values[0], values[1]};
}

}  // namespace

std::string clubName(const char *name) {
  if (name) for (auto pair : aliases) if (!strcmp(name, pair.api)) return pair.drum;
  return {};
}

JsonDocument responseFilter(bool standings) {
  JsonDocument filter;
  if (standings) {
    filter["season"]["currentMatchday"] = true;
    auto group = filter["standings"][0].to<JsonObject>();
    group["type"] = true;
    auto row = group["table"][0].to<JsonObject>();
    row["team"]["name"] = true;
    for (auto key : {"position", "points", "goalDifference", "playedGames"}) row[key] = true;
  } else {
    auto match = filter["matches"][0].to<JsonObject>();
    for (auto key : {"status", "utcDate", "matchday", "minute"}) match[key] = true;
    match["homeTeam"]["name"] = true;
    match["awayTeam"]["name"] = true;
    match["score"]["fullTime"]["home"] = true;
    match["score"]["fullTime"]["away"] = true;
  }
  return filter;
}

bool readStandings(JsonObjectConst response, Data &out) {
  for (JsonObjectConst group : response["standings"].as<JsonArrayConst>()) {
    if (group["type"] != "TOTAL") continue;
    std::vector<Standing> rows;
    for (JsonObjectConst row : group["table"].as<JsonArrayConst>()) {
      if (rows.size() >= 32 || !row["position"].is<int>() || !row["points"].is<int>() ||
          !row["goalDifference"].is<int>() || !row["playedGames"].is<int>()) return false;
      rows.push_back({clubName(row["team"]["name"]), row["position"], row["points"], row["goalDifference"], row["playedGames"]});
    }
    if (rows.empty()) return false;
    std::sort(rows.begin(), rows.end(), [](const Standing &a, const Standing &b) { return a.position < b.position; });
    out.standings = std::move(rows);
    out.week = response["season"]["currentMatchday"] | 0;
    return true;
  }
  return false;
}

bool readMatches(JsonObjectConst response, Data &out) {
  if (!response["matches"].is<JsonArrayConst>()) return false;
  std::vector<Match> rows;
  for (JsonObjectConst row : response["matches"].as<JsonArrayConst>()) {
    if (rows.size() >= 96 || !row["status"].is<const char *>() || !row["utcDate"].is<const char *>()) return false;
    rows.push_back({clubName(row["homeTeam"]["name"]), clubName(row["awayTeam"]["name"]),
                    row["status"].as<std::string>(), row["utcDate"].as<std::string>(), row["matchday"] | 0,
                    row["score"]["fullTime"]["home"] | -1, row["score"]["fullTime"]["away"] | -1,
                    row["minute"] | -1});
  }
  std::stable_sort(rows.begin(), rows.end(), [](const Match &a, const Match &b) { return a.utc < b.utc; });
  out.matches = std::move(rows);
  return true;
}

bool inPlay(const Match &match) {
  return match.status == "IN_PLAY" || match.status == "PAUSED" || match.status == "LIVE";
}

unsigned gamesLive(const Data &data) {
  return std::count_if(data.matches.begin(), data.matches.end(), inPlay);
}

Mode displayMode(Mode requested, const Data &data) {
  return requested == Mode::automatic ? (gamesLive(data) ? Mode::live : Mode::table) : requested;
}

std::array<std::string, 2> digits(int value) {
  if (value < -59 || value > 199) return {"", "?"};
  if (value < 0) return {value > -10 ? "−" : "−" + std::to_string(-value / 10), std::to_string(-value % 10)};
  return {value < 10 ? "" : std::to_string(value / 10), std::to_string(value % 10)};
}

Row renderRow(const Data &data, Mode requested, Stat stat, uint16_t row, uint16_t rows, unsigned page,
              const std::string &highlight) {
  if (!row || row > rows) return {};
  const auto mode = displayMode(requested, data);
  if (mode == Mode::table) {
    if (row == 1) {
      if (stat == Stat::difference) return {"GOAL DIFFERENCE", "", ""};
      if (stat == Stat::played) return {"PLAYED", "", ""};
      return data.week >= 1 && data.week <= 99 ? withDigits("MATCHWEEK", digits(data.week)) : Row{"PREMIER LEAGUE", "", ""};
    }
    const auto body = rows - 1u;
    if (data.standings.empty()) return {};
    const auto index = (page % ((data.standings.size() + body - 1) / body)) * body + row - 2;
    if (index >= data.standings.size()) return {};
    const auto &entry = data.standings[index];
    const int value = stat == Stat::difference ? entry.difference : stat == Stat::played ? entry.played : entry.points;
    return entry.club.empty() ? Row{} : withDigits(entry.club, digits(value));
  }

  const bool live = mode == Mode::live;
  const auto perPage = (rows - 1) / 3;
  int fixtureWeek = 0;
  bool results = false;
  if (!live) {
    const auto next = std::find_if(data.matches.begin(), data.matches.end(), scheduled);
    if (next != data.matches.end()) fixtureWeek = next->week;
    else {
      const auto last = std::find_if(data.matches.rbegin(), data.matches.rend(), final);
      if (last != data.matches.rend()) { fixtureWeek = last->week; results = true; }
    }
  }
  if (row == 1) return {live ? "LIVE" : results ? "RESULTS" : "FIXTURES", "", ""};
  if (!perPage || row - 2u >= unsigned(perPage * 3)) return {};

  const auto active = std::find_if(data.matches.begin(), data.matches.end(), inPlay);
  const auto last = std::find_if(data.matches.rbegin(), data.matches.rend(), final);
  const std::string matchDate = active != data.matches.end() ? active->utc.substr(0, 10) :
                                last != data.matches.rend() ? last->utc.substr(0, 10) : "";
  const auto select = [&](const Match &match) {
    if (live) return inPlay(match) || (final(match) && match.utc.compare(0, 10, matchDate) == 0);
    return fixtureWeek && match.week == fixtureWeek && (results ? final(match) : scheduled(match));
  };
  const unsigned matches = std::count_if(data.matches.begin(), data.matches.end(), select);
  if (!matches) return {};
  const unsigned index = (page % ((matches + perPage - 1) / perPage)) * perPage + (row - 2) / 3;
  if (index >= matches) return {};
  unsigned count = 0;
  for (const auto &match : data.matches) {
    if (!select(match) || count++ != index) continue;
    const auto slot = (row - 2) % 3;
    if (slot == 0) return withDigits(matchStatus(match), scheduled(match) ? kickoff(match.utc) :
                                    match.minute >= 0 ? digits(match.minute) : std::array<std::string, 2>{});
    const auto &club = slot == 1 ? match.home : match.away;
    const auto goals = slot == 1 ? match.homeGoals : match.awayGoals;
    if (club.empty()) return {};
    if (!highlight.empty() && club == highlight && page % 2 == 0) return {club, "c:yellow", "c:yellow"};
    return withDigits(club, goals < 0 ? std::array<std::string, 2>{} : digits(goals));
  }
  return {};
}

bool onDrum(const std::string &item, bool header, unsigned column) {
  auto contains = [&](const auto &drum) {
    return std::any_of(std::begin(drum), std::end(drum), [&](const char *token) { return item == token; });
  };
  return header ? (column == 1 ? contains(drums::header_name) : contains(drums::header_digit)) :
                  (column == 1 ? contains(drums::name) : contains(drums::digit));
}

}  // namespace epl
