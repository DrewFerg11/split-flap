#include "league.h"
#include "drums.h"

#include <algorithm>
#include <cstring>

namespace epl {
namespace {

constexpr time_t HOUR = 3600;
constexpr size_t MAX_EVENTS = 24;
constexpr size_t MAX_MATCHES = 80;

const char *const DAYS[] = {"SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"};
const char *const DIVIDER = "|divider";

bool sameMatch(const Match &a, const Match &b) {
  return a.home == b.home && a.away == b.away && a.kickoff == b.kickoff && a.week == b.week && a.phase == b.phase &&
         a.minute == b.minute && a.homeGoals == b.homeGoals && a.awayGoals == b.awayGoals &&
         a.homeReds == b.homeReds && a.awayReds == b.awayReds && a.homeYellows == b.homeYellows &&
         a.awayYellows == b.awayYellows && a.cardsSeen == b.cardsSeen;   // a baseline alone must be kept
}

bool scheduled(const Match &match) { return match.phase == Phase::scheduled; }
bool finished(const Match &match) { return match.phase == Phase::fullTime; }

// The live test (2026-12-08/09) saw CDN nodes disagree: the clock stepped back and the status flipped
// between halves. A game therefore only moves forward; anything older is ignored.
bool forward(const Match &current, const Match &next) {
  if (next.phase == Phase::unknown) return false;
  if (current.phase == Phase::postponed) return next.phase == Phase::postponed || next.phase == Phase::scheduled;
  if (next.phase == Phase::postponed) return current.phase == Phase::scheduled || current.phase == Phase::postponed;
  if (next.phase < current.phase) return false;
  return next.phase != current.phase || next.minute < 0 || next.minute >= current.minute;
}

void record(Data &data, EventKind kind, const Match &game, uint16_t team, int minute, time_t now) {
  // Yellow cards only flash on a club's row: they keep their own short list, so a busy matchday's yellows
  // can't push a game's goals and red cards out of its event log.
  auto &list = kind == EventKind::yellowCard ? data.yellows : data.events;
  list.push_back({kind, game.home, game.away, team, minute, now});
  if (list.size() > MAX_EVENTS) list.erase(list.begin());
}

// Events come from changes in the counts, not from a source's event list: a revised or re-issued event
// (seen on both sources) then can't flash twice.
void compare(Data &data, const Match &before, const Match &after, time_t now) {
  if (before.phase == Phase::fullTime || after.phase == Phase::scheduled || after.phase == Phase::postponed) return;
  const bool kickedOff = before.phase == Phase::scheduled;
  const int homeBefore = kickedOff ? 0 : before.homeGoals, awayBefore = kickedOff ? 0 : before.awayGoals;
  const int minute = after.minute >= 0 ? after.minute : before.minute;
  if (homeBefore >= 0 && after.homeGoals >= 0 && after.homeGoals != homeBefore)
    record(data, after.homeGoals > homeBefore ? EventKind::goal : EventKind::noGoal, after, after.home, minute, now);
  if (awayBefore >= 0 && after.awayGoals >= 0 && after.awayGoals != awayBefore)
    record(data, after.awayGoals > awayBefore ? EventKind::goal : EventKind::noGoal, after, after.away, minute, now);
  if (after.homeReds > before.homeReds) record(data, EventKind::redCard, after, after.home, minute, now);
  if (after.awayReds > before.awayReds) record(data, EventKind::redCard, after, after.away, minute, now);
  // Yellow counts flash only against an earlier ESPN baseline: the first counts for a game (on the scores
  // fallback or the cards-only request alike) are taken silently, as mergeCards() does.
  if (before.cardsSeen && after.homeYellows > before.homeYellows)
    record(data, EventKind::yellowCard, after, after.home, minute, now);
  if (before.cardsSeen && after.awayYellows > before.awayYellows)
    record(data, EventKind::yellowCard, after, after.away, minute, now);
}

// A yellow card has no status flap: it shows on the club's row instead (yellowFor).
bool onStatusRow(EventKind kind) { return kind != EventKind::yellowCard; }

const Event *flashing(const Data &data, const Match &game, time_t now) {
  for (auto event = data.events.rbegin(); event != data.events.rend(); ++event)
    if (event->home == game.home && event->away == game.away && now - event->at < time_t(FLASH_SECONDS) &&
        onStatusRow(event->kind))
      return &*event;
  return nullptr;
}

// A yellow card for this club in this game within the flash time.
bool yellowFor(const Data &data, const Match &game, uint16_t team, time_t now) {
  return std::any_of(data.yellows.begin(), data.yellows.end(), [&](const Event &event) {
    return event.home == game.home && event.away == game.away &&
           event.team == team && now - event.at < time_t(FLASH_SECONDS);
  });
}

const char *eventName(EventKind kind) {
  return kind == EventKind::goal ? "GOAL!" : kind == EventKind::noGoal ? "NO GOAL" : "RED CARD";
}

const char *phaseName(Phase phase) {
  switch (phase) {
    case Phase::scheduled: return "KICK OFF";
    case Phase::firstHalf: return "1ST HALF";
    case Phase::halfTime: return "HALF TIME";
    case Phase::secondHalf: return "2ND HALF";
    case Phase::extraTime: return "EXTRA TIME";
    case Phase::penalties: return "PENALTIES";
    case Phase::fullTime: return "FULL TIME";
    case Phase::postponed: return "POSTPONED";
    default: return "";
  }
}

// The kick-off in the controller's time zone: hour on the left digit, quarter-hour on the right.
std::array<std::string, 2> kickoffTime(time_t kickoff) {
  std::tm local{};
  if (!localtime_r(&kickoff, &local)) return {};
  if (local.tm_min % 15) return {std::to_string(local.tm_hour), "?"};
  char minute[4];
  snprintf(minute, sizeof minute, ":%02d", local.tm_min);
  return {std::to_string(local.tm_hour), minute};
}

int localDay(time_t when) {
  std::tm local{};
  if (!localtime_r(&when, &local)) return -1;
  return (local.tm_year + 1900) * 400 + local.tm_yday;
}

Row row(const std::string &name, const std::array<std::string, 2> &values = {}) { return {name, values[0], values[1]}; }
// A club with its goals; no goals yet (-1) leaves the digits blank.
Row club(uint16_t team, int goals = -1) { return row(flapName(team), goals < 0 ? std::array<std::string, 2>{} : digits(goals)); }

// Games for the live view: on now, just finished, or kicking off within a few hours.
std::vector<const Match *> liveGames(const Data &data, time_t now) {
  std::vector<const Match *> games;
  for (const auto &match : data.matches)
    if (inPlay(match) || (match.kickoff >= now - 3 * HOUR && match.kickoff <= now + 6 * HOUR)) games.push_back(&match);
  return games;
}

// Splits 'body' rows into pages of whole blocks.
template <typename Block>
std::vector<Row> paginate(const std::vector<Block> &blocks, size_t body, unsigned page, unsigned *pages) {
  std::vector<std::vector<Row>> sheets(1);
  for (const auto &block : blocks) {
    if (block.size() > body) continue;
    if (sheets.back().size() + block.size() > body) sheets.emplace_back();
    sheets.back().insert(sheets.back().end(), block.begin(), block.end());
  }
  if (pages) *pages = unsigned(sheets.size());
  return sheets[page % sheets.size()];
}

std::vector<Row> tableView(const Data &data, const View &view, size_t body, unsigned *pages, Row &header) {
  static const char *const LABELS[] = {"MATCHWEEK", "GOAL DIFFERENCE", "GOALS FOR", "GOALS AGAINST", "PLAYED"};
  header = {LABELS[unsigned(view.stat)], "", ""};
  if (view.stat == Stat::points) {
    if (data.week >= 1 && data.week <= 99) header = {"MATCHWEEK", data.week >= 10 ? std::to_string(data.week / 10) : "",
                                                     std::to_string(data.week % 10)};
    else header = {"PREMIER LEAGUE", "", ""};
  }
  std::vector<std::vector<Row>> blocks;
  for (const auto &entry : data.standings) {
    const int value = view.stat == Stat::difference ? entry.goalsFor - entry.goalsAgainst :
                      view.stat == Stat::goalsFor ? entry.goalsFor :
                      view.stat == Stat::goalsAgainst ? entry.goalsAgainst :
                      view.stat == Stat::played ? entry.played : entry.points;
    Row line = row(flapName(entry.team), digits(value));
    if (view.highlight && entry.team == view.highlight && line[1].empty()) line[1] = "#star";
    blocks.push_back({line});
  }
  return paginate(blocks, body, view.page, pages);
}

std::string gameLabel(const Match &game) { return std::string(flapName(game.home)) + " v " + flapName(game.away); }

std::vector<Row> liveView(const Data &data, const View &view, size_t body, unsigned *pages) {
  auto games = liveGames(data, view.now);
  // One chosen game of today's, whatever its state (kick-off time, live, full time); otherwise every game in
  // the live window, a page each.
  if (view.game) {
    const auto chosen = std::find_if(data.matches.begin(), data.matches.end(), [&](const Match &match) {
      return match.home == view.game && localDay(match.kickoff) == localDay(view.now);
    });
    if (chosen != data.matches.end()) games = {&*chosen};
  }
  std::vector<std::vector<Row>> blocks;
  for (const auto *game : games) {
    const int minute = shownMinute(*game, view.now, view.minuteStep);
    Row status = row(phaseName(game->phase), scheduled(*game) ? kickoffTime(game->kickoff) :
                     inPlay(*game) && minute >= 0 && game->phase != Phase::halfTime ? digits(minute) :
                     std::array<std::string, 2>{});
    if (const Event *event = flashing(data, *game, view.now))
      status = row(eventName(event->kind), event->minute >= 0 ? digits(event->minute) : std::array<std::string, 2>{});
    // A club with a red card shows the red flap on its free left digit for the rest of the game; a yellow
    // card shows the yellow flap there for FLASH_SECONDS.
    auto side = [&](uint16_t team, int goals, int reds) {
      Row line = club(team, goals);
      if (line[1].empty() && reds > 0) line[1] = "c:red";
      else if (line[1].empty() && yellowFor(data, *game, team, view.now)) line[1] = "c:yellow";
      return line;
    };
    blocks.push_back({status, side(game->home, game->homeGoals, game->homeReds),
                      side(game->away, game->awayGoals, game->awayReds)});
  }
  // One game: the spare rows carry its event log, two rows per event, newest kept when they don't all fit.
  if (games.size() == 1 && body > 4) {
    std::vector<Row> log;
    for (const auto &event : data.events) {
      if (event.home != games[0]->home || event.away != games[0]->away || !onStatusRow(event.kind)) continue;
      log.push_back(row(eventName(event.kind), event.minute >= 0 ? digits(event.minute) : std::array<std::string, 2>{}));
      log.push_back(club(event.team));
    }
    const size_t room = (body - 4) / 2 * 2;
    if (log.size() > room) log.erase(log.begin(), log.end() - room);
    if (!log.empty()) {
      blocks[0].push_back({DIVIDER, DIVIDER, DIVIDER});
      blocks[0].insert(blocks[0].end(), log.begin(), log.end());
    }
  }
  return paginate(blocks, body, view.page, pages);
}

std::vector<Row> resultsView(const Data &data, const View &view, size_t body, unsigned *pages) {
  // The latest matchweek with a result; ESPN has no matchweek, so its results group by day.
  const auto last = std::find_if(data.matches.rbegin(), data.matches.rend(), finished);
  std::vector<std::vector<Row>> blocks;
  if (last != data.matches.rend()) {
    for (const auto &match : data.matches) {
      if (!finished(match) || (last->week ? match.week != last->week : localDay(match.kickoff) != localDay(last->kickoff)))
        continue;
      blocks.push_back({club(match.home, match.homeGoals), club(match.away, match.awayGoals)});
    }
  }
  return paginate(blocks, body, view.page, pages);
}

std::vector<Row> fixturesView(const Data &data, const View &view, size_t body, unsigned *pages) {
  // The day on its own row, then home with the kick-off time and away; a day's first game keeps its day row.
  std::vector<std::vector<Row>> blocks;
  int day = -1;
  for (const auto &match : data.matches) {
    if (!scheduled(match) || match.kickoff < view.now - 3 * HOUR) continue;
    std::vector<Row> block;
    const int date = localDay(match.kickoff);
    if (date != day) {
      std::tm local{};
      localtime_r(&match.kickoff, &local);
      block.push_back(row(DAYS[local.tm_wday % 7]));
      day = date;
    }
    block.push_back(row(flapName(match.home), kickoffTime(match.kickoff)));
    block.push_back(club(match.away));
    blocks.push_back(std::move(block));
    if (blocks.size() >= 20) break;
  }
  return paginate(blocks, body, view.page, pages);
}

}  // namespace

static void addLog(Data &data, time_t now, std::string text) {
  data.log.push_back({now, std::move(text)});
  if (data.log.size() > MAX_LOG) data.log.erase(data.log.begin());
}

static std::string scorePair(int home, int away) {
  auto side = [](int value) { return value < 0 ? std::string("-") : std::to_string(value); };
  return side(home) + "-" + side(away);
}

// A game's first ESPN yellow counts: taken as a baseline, without flashing (both merge paths).
static void logBaseline(Data &data, const Match &game, time_t now, const char *source) {
  addLog(data, now, gameLabel(game) + ": yellow cards " + scorePair(game.homeYellows, game.awayYellows) +
                        " when first seen (" + (*source ? source : "ESPN") + "; not flashed)");
}

// A log line for what changed in a game that the display shows (not the minute ticking on).
static void logChange(Data &data, const Match &before, const Match &after, time_t now, const char *source) {
  std::string what;
  auto add = [&](const std::string &part) { what += (what.empty() ? "" : "; ") + part; };
  if (after.phase != before.phase) add(std::string(phaseName(before.phase)) + " -> " + phaseName(after.phase));
  if (after.homeGoals != before.homeGoals || after.awayGoals != before.awayGoals)
    add("score " + scorePair(before.homeGoals, before.awayGoals) + " -> " + scorePair(after.homeGoals, after.awayGoals));
  if (after.homeReds != before.homeReds || after.awayReds != before.awayReds)
    add("red cards " + scorePair(before.homeReds, before.awayReds) + " -> " + scorePair(after.homeReds, after.awayReds));
  if (before.cardsSeen && (after.homeYellows != before.homeYellows || after.awayYellows != before.awayYellows))
    add("yellow cards " + scorePair(before.homeYellows, before.awayYellows) + " -> " +
        scorePair(after.homeYellows, after.awayYellows));
  if (!before.cardsSeen && after.cardsSeen) logBaseline(data, after, now, source);
  if (what.empty()) return;
  const std::string minute = after.minute >= 0 ? " " + std::to_string(after.minute) + "'" : "";
  addLog(data, now, gameLabel(after) + minute + ": " + what + (*source ? std::string(" (") + source + ")" : ""));
}

bool merge(Data &data, const Matches &incoming, time_t now, const char *source) {
  bool changed = false;
  for (Match next : incoming) {
    if (next.phase == Phase::unknown) continue;
    const auto existing = std::find_if(data.matches.begin(), data.matches.end(), [&](const Match &match) {
      return match.home == next.home && match.away == next.away;
    });
    if (existing == data.matches.end()) {
      next.minuteAt = now;
      // First seen on ESPN: in play, its counts are the baseline (logged); before kick-off or after full time
      // the baseline waits for its first in-play ESPN reading, which logs it.
      if (next.cardsSeen && inPlay(next)) logBaseline(data, next, now, source);
      else next.cardsSeen = false;
      data.matches.push_back(next);
      changed = true;
      continue;
    }
    if (!forward(*existing, next)) continue;
    if (next.phase == existing->phase && next.minute < 0) next.minute = existing->minute;
    next.homeYellows = std::max(next.homeYellows, existing->homeYellows);   // premierleague.com has none
    next.awayYellows = std::max(next.awayYellows, existing->awayYellows);
    // A baseline once taken is kept; a new one is only taken in play (as on insertion).
    next.cardsSeen = existing->cardsSeen || (next.cardsSeen && inPlay(next));
    next.minuteAt = next.minute != existing->minute || next.phase != existing->phase ? now : existing->minuteAt;
    if (!next.week) next.week = existing->week;
    compare(data, *existing, next, now);
    logChange(data, *existing, next, now, source);
    if (!sameMatch(*existing, next)) {
      *existing = next;
      changed = true;
    }
  }
  if (changed)
    std::stable_sort(data.matches.begin(), data.matches.end(), [](const Match &a, const Match &b) { return a.kickoff < b.kickoff; });
  return changed;
}

void prune(Data &data, time_t now) {
  auto stale = [&](const Match &match) {
    return (finished(match) || match.phase == Phase::postponed) && match.kickoff < now - 10 * 24 * HOUR;
  };
  data.matches.erase(std::remove_if(data.matches.begin(), data.matches.end(), stale), data.matches.end());
  while (data.matches.size() > MAX_MATCHES) {
    const auto oldest = std::find_if(data.matches.begin(), data.matches.end(), finished);
    data.matches.erase(oldest == data.matches.end() ? data.matches.begin() : oldest);
  }
}

bool inPlay(const Match &match) {
  return match.phase == Phase::firstHalf || match.phase == Phase::halfTime || match.phase == Phase::secondHalf ||
         match.phase == Phase::extraTime || match.phase == Phase::penalties;
}

unsigned gamesLive(const Data &data) { return unsigned(std::count_if(data.matches.begin(), data.matches.end(), inPlay)); }

bool matchWindow(const Data &data, time_t now) {
  return std::any_of(data.matches.begin(), data.matches.end(), [&](const Match &match) {
    if (inPlay(match)) return true;
    // From 15 minutes before kick-off; a finished game stays up for about half an hour after its whistle.
    if (scheduled(match)) return match.kickoff - 15 * 60 <= now && now < match.kickoff + 3 * HOUR;
    return finished(match) && match.kickoff <= now && now < match.kickoff + 150 * 60;
  });
}

Mode displayMode(Mode requested, const Data &data, time_t now) {
  if (requested != Mode::automatic) return requested;
  return matchWindow(data, now) ? Mode::live : Mode::table;
}

std::array<std::string, 2> digits(int value) {
  if (value < -59 || value > 199) return {"", "?"};
  if (value < 0) return {value > -10 ? "−" : "−" + std::to_string(-value / 10), std::to_string(-value % 10)};
  return {value < 10 ? "" : std::to_string(value / 10), std::to_string(value % 10)};
}

// Today's games (the controller's local day), in kick-off order: finished, in play and still to come.
std::vector<std::string> todaysGameLabels(const Data &data, time_t now) {
  std::vector<std::string> labels;
  for (const auto &match : data.matches)
    if (localDay(match.kickoff) == localDay(now)) labels.push_back(gameLabel(match));
  return labels;
}

uint16_t todaysGameHome(const Data &data, time_t now, const std::string &label) {
  for (const auto &match : data.matches)
    if (localDay(match.kickoff) == localDay(now) && gameLabel(match) == label) return match.home;
  return 0;
}

bool mergeCards(Data &data, const Matches &incoming, time_t now, const char *source) {
  bool changed = false;
  for (const auto &next : incoming) {
    const auto existing = std::find_if(data.matches.begin(), data.matches.end(), [&](const Match &match) {
      return match.home == next.home && match.away == next.away;
    });
    if (existing == data.matches.end() || finished(*existing)) continue;
    // The first counts for a game are a baseline (after a restart mid-match, say): bookings made before
    // the controller was watching don't flash. Only later rises do.
    if (!existing->cardsSeen && !inPlay(next)) continue;   // a baseline is only taken from an in-play reading
    if (!existing->cardsSeen) {
      existing->homeYellows = std::max(existing->homeYellows, next.homeYellows);
      existing->awayYellows = std::max(existing->awayYellows, next.awayYellows);
      existing->cardsSeen = true;
      logBaseline(data, *existing, now, source);
      changed = true;
      continue;
    }
    const int minute = next.minute >= 0 ? next.minute : existing->minute;
    if (next.homeYellows > existing->homeYellows || next.awayYellows > existing->awayYellows)
      addLog(data, now, gameLabel(*existing) + " " + std::to_string(minute) + "': yellow cards " +
                            scorePair(existing->homeYellows, existing->awayYellows) + " -> " +
                            scorePair(std::max(existing->homeYellows, next.homeYellows),
                                 std::max(existing->awayYellows, next.awayYellows)) + " (" + source + ")");
    if (next.homeYellows > existing->homeYellows) {
      record(data, EventKind::yellowCard, *existing, existing->home, minute, now);
      existing->homeYellows = next.homeYellows;
      changed = true;
    }
    if (next.awayYellows > existing->awayYellows) {
      record(data, EventKind::yellowCard, *existing, existing->away, minute, now);
      existing->awayYellows = next.awayYellows;
      changed = true;
    }
  }
  return changed;
}

int shownMinute(const Match &game, time_t now, int step) {
  if (game.minute < 0) return -1;
  int minute = game.minute;
  const bool running = game.phase == Phase::firstHalf || game.phase == Phase::secondHalf ||
                       game.phase == Phase::extraTime;
  if (running && game.minuteAt && now > game.minuteAt)
    minute += int(std::min<time_t>((now - game.minuteAt) / 60, MINUTE_LEAD));
  return step > 1 ? minute / step * step : minute;
}

std::vector<Row> render(const Data &data, const View &view, uint16_t rows, unsigned *pages) {
  if (pages) *pages = 1;
  std::vector<Row> board(rows);
  if (!rows) return board;
  const size_t top = view.header ? 1u : 0u;   // the header row, when the board has one
  const size_t body = rows - top;
  Row title;                                   // the header text; dropped when there is no header row
  const auto mode = displayMode(view.mode, data, view.now);
  std::vector<Row> content;
  switch (mode) {
    case Mode::live:
      title = {"LIVE", "", ""};
      content = liveView(data, view, body, pages);
      break;
    case Mode::results:
      title = {"RESULTS", "", ""};
      content = resultsView(data, view, body, pages);
      break;
    case Mode::fixtures:
      title = {"FIXTURES", "", ""};
      content = fixturesView(data, view, body, pages);
      break;
    default:
      content = tableView(data, view, body, pages, title);
      break;
  }
  if (top) board[0] = title;
  std::copy_n(content.begin(), std::min(content.size(), body), board.begin() + top);
  return board;
}

bool onDrum(const std::string &item, bool header, unsigned column) {
  auto contains = [&](const auto &drum) {
    return std::any_of(std::begin(drum), std::end(drum), [&](const char *token) { return item == token; });
  };
  return header ? (column == 1 ? contains(drums::header_name) : contains(drums::header_digit)) :
                  (column == 1 ? contains(drums::name) : contains(drums::digit));
}

}  // namespace epl
