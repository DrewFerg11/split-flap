#pragma once

#include <ArduinoJson.h>
#include <array>
#include <cstdint>
#include <ctime>
#include <string>
#include <vector>

namespace epl {

enum class Mode : uint8_t { automatic, table, live, results, fixtures };
enum class Stat : uint8_t { points, difference, goalsFor, goalsAgainst, played };
inline constexpr const char *MODE_NAMES[] = {"auto", "table", "live", "results", "fixtures"};
inline constexpr const char *STAT_NAMES[] = {"points", "gd", "gf", "ga", "played"};

// In the order a game runs. A source may only move a game forward; see merge().
enum class Phase : uint8_t { scheduled, firstHalf, halfTime, secondHalf, extraTime, penalties, fullTime, postponed, unknown };

struct Standing {
  uint16_t team;  // premierleague.com team ID, the display's club ID for every source
  int position, played, points, goalsFor, goalsAgainst;
};

struct Match {
  uint16_t home = 0, away = 0;  // premierleague.com team IDs
  time_t kickoff = 0;           // UTC
  int week = 0;                 // 0 when the source has no matchweek (ESPN)
  Phase phase = Phase::unknown;
  int minute = -1;              // total minute including stoppage time; -1 when unknown
  int homeGoals = -1, awayGoals = -1;
  int homeReds = 0, awayReds = 0;
  int homeYellows = 0, awayYellows = 0;  // ESPN only: premierleague.com's match list has no yellow cards
  bool cardsSeen = false;                // the first ESPN yellow counts arrived (a baseline: they don't flash)
  time_t minuteAt = 0;                   // when 'minute' last changed; the display counts on from it
};
using Matches = std::vector<Match>;

enum class EventKind : uint8_t { goal, noGoal, redCard, yellowCard };
struct Event {
  EventKind kind;
  uint16_t home, away;  // the game
  uint16_t team;        // the club it happened to
  int minute;
  time_t at;            // when the display saw it
};

// One line of the match log: a change the app saw in a game (half, score, cards) and which feed said so.
struct LogLine {
  time_t at;
  std::string text;
};
inline constexpr size_t MAX_LOG = 100;   // in memory only: the oldest line goes first, a restart starts empty

struct Data {
  int season = 0;  // starting year: 2026 is 2026/27
  int week = 0;
  bool tableLive = false;
  std::vector<Standing> standings;
  Matches matches;            // by kickoff
  std::vector<Event> yellows;  // recent yellow cards, apart from 'events' so they don't push goals out of the log
  std::vector<Event> events;  // oldest first
  std::vector<LogLine> log;   // oldest first, at most MAX_LOG
};

const char *flapName(uint16_t team);  // "" for a club that isn't on the name drum
uint16_t fromEspn(unsigned id);       // premierleague.com ID, or 0
int seasonFor(time_t now);            // the season running at 'now' (it starts in July)

// Read every feed with its filter and this nesting limit: ESPN's scoreboard nests 15 levels deep, past
// ArduinoJson's default of 10.
inline constexpr uint8_t NESTING_LIMIT = 32;

// premierleague.com backend (sdp-prem-prod.premier-league-prod.pulselive.com)
JsonDocument pulseFilter(bool standings);
bool readPulseStandings(JsonObjectConst response, Data &out);
bool readPulseMatches(JsonObjectConst response, Matches &out);
bool pulseKickoff(const char *local, const char *zone, time_t &utc);  // UK local time to UTC

// ESPN (site.api.espn.com), the fallback
JsonDocument espnFilter(bool standings);
bool readEspnStandings(JsonObjectConst response, Data &out);
bool readEspnMatches(JsonObjectConst response, Matches &out);

// Applies a source's games. Returns true when anything on the display could change.
// 'source' names the feed for the match log ("premierleague.com", "ESPN").
bool merge(Data &data, const Matches &incoming, time_t now, const char *source = "");
void prune(Data &data, time_t now);

bool inPlay(const Match &match);
unsigned gamesLive(const Data &data);
bool matchWindow(const Data &data, time_t now);  // a game is on, about to start or just finished
Mode displayMode(Mode requested, const Data &data, time_t now);

using Row = std::array<std::string, 3>;
struct View {
  Mode mode = Mode::automatic;
  Stat stat = Stat::points;
  uint16_t highlight = 0;  // premierleague.com team ID, 0 for none
  unsigned page = 0;
  time_t now = 0;
  bool header = true;      // false: row 1 has club drums like the rest, and every row shows a club
  uint16_t game = 0;       // live mode: only today's game with this home club (0, or none today: every game)
  int minuteStep = 1;      // live mode: the minute shown moves in steps of this many minutes (1, 5, 10)
};
// Every row of the board for one page; 'pages' receives the page count of the view shown.
std::vector<Row> render(const Data &data, const View &view, uint16_t rows, unsigned *pages = nullptr);
std::array<std::string, 2> digits(int value);
bool onDrum(const std::string &item, bool header, unsigned column);
// Today's games as "HOME v AWAY" (flap names), finished, in play and to come, and the home club of the one with
// that label (0: no such game today).
std::vector<std::string> todaysGameLabels(const Data &data, time_t now);
uint16_t todaysGameHome(const Data &data, time_t now, const std::string &label);
// Yellow-card counts from ESPN for games already known (premierleague.com's match list has none). A rise
// records a yellow-card event. Returns true when anything changed.
bool mergeCards(Data &data, const Matches &incoming, time_t now, const char *source = "ESPN");
// The minute shown for a game in play: the feed's minute, counted on with the clock between updates (at most
// MINUTE_LEAD ahead of the feed), in steps of 'step' minutes. -1 when unknown.
int shownMinute(const Match &game, time_t now, int step);
inline constexpr int MINUTE_LEAD = 3;

inline constexpr unsigned FLASH_SECONDS = 30;  // how long GOAL!, NO GOAL and RED CARD stay on a status row

}  // namespace epl
