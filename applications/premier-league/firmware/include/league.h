#pragma once

#include <ArduinoJson.h>
#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace epl {

enum class Mode : uint8_t { automatic, table, live, fixtures };
enum class Stat : uint8_t { points, difference, played };
inline constexpr const char *MODE_NAMES[] = {"auto", "table", "live", "fixtures"};
inline constexpr const char *STAT_NAMES[] = {"points", "gd", "played"};

struct Standing { std::string club; int position, points, difference, played; };
struct Match {
  std::string home, away, status, utc;
  int week, homeGoals, awayGoals, minute;
};
struct Data {
  int week = 0;
  std::vector<Standing> standings;
  std::vector<Match> matches;
};

using Row = std::array<std::string, 3>;

std::string clubName(const char *name);
JsonDocument responseFilter(bool standings);
bool readStandings(JsonObjectConst response, Data &out);
bool readMatches(JsonObjectConst response, Data &out);
bool inPlay(const Match &match);
unsigned gamesLive(const Data &data);
Mode displayMode(Mode requested, const Data &data);
Row renderRow(const Data &data, Mode mode, Stat stat, uint16_t row, uint16_t rows, unsigned page,
              const std::string &highlight = {});
std::array<std::string, 2> digits(int value);
bool onDrum(const std::string &item, bool header, unsigned column);

}  // namespace epl
