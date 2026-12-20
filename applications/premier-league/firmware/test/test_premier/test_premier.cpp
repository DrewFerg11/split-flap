#include <unity.h>
#include <algorithm>

#include <cstdlib>
#include <fstream>
#include "league.h"
#include "starter_board.h"

using namespace epl;

// Fixtures: invented results in the shape of the real responses (2026-12-17).
constexpr time_t SAT_1230 = 1797683400;  // 2026-12-19 12:30 UTC, the first kick-off in the fixtures
constexpr time_t MINUTE = 60, HOUR = 3600;

void setUp() {
  setenv("TZ", "GMT0BST,M3.5.0/1,M10.5.0", 1);
  tzset();
}
void tearDown() {}

static JsonDocument load(const char *name, bool pulse, bool standings) {
  JsonDocument document;
  std::ifstream input(std::string("test/fixtures/") + name);
  TEST_ASSERT_TRUE_MESSAGE(input.good(), name);
  auto filter = pulse ? pulseFilter(standings) : espnFilter(standings);
  TEST_ASSERT_FALSE(bool(deserializeJson(document, input, DeserializationOption::Filter(filter),
                                         DeserializationOption::NestingLimit(NESTING_LIMIT))));
  return document;
}

static Matches pulseGames(const char *name) {
  Matches games;
  TEST_ASSERT_TRUE(readPulseMatches(load(name, true, false).as<JsonObjectConst>(), games));
  return games;
}

static Data season() {
  Data data;
  TEST_ASSERT_TRUE(readPulseStandings(load("pulse-standings.json", true, true).as<JsonObjectConst>(), data));
  merge(data, pulseGames("pulse-recent.json"), SAT_1230 - 24 * HOUR);
  merge(data, pulseGames("pulse-prematch.json"), SAT_1230 - 24 * HOUR);
  return data;
}

static void assertRow(const Row &row, const char *name, const char *tens, const char *units) {
  TEST_ASSERT_EQUAL_STRING(name, row[0].c_str());
  TEST_ASSERT_EQUAL_STRING(tens, row[1].c_str());
  TEST_ASSERT_EQUAL_STRING(units, row[2].c_str());
}

static void test_pulse_standings() {
  Data data;
  TEST_ASSERT_TRUE(readPulseStandings(load("pulse-standings.json", true, true).as<JsonObjectConst>(), data));
  TEST_ASSERT_EQUAL(20, data.standings.size());
  TEST_ASSERT_EQUAL(15, data.week);
  TEST_ASSERT_EQUAL(2026, data.season);
  TEST_ASSERT_FALSE(data.tableLive);
  TEST_ASSERT_EQUAL_STRING("NOTT'M FOREST", flapName(data.standings[0].team));
  TEST_ASSERT_EQUAL(41, data.standings[0].points);
  TEST_ASSERT_EQUAL_STRING("HULL CITY", flapName(data.standings[19].team));
  TEST_ASSERT_EQUAL(-42, data.standings[19].goalsFor - data.standings[19].goalsAgainst);
  for (size_t i = 0; i < data.standings.size(); ++i) {
    TEST_ASSERT_EQUAL(int(i + 1), data.standings[i].position);
    TEST_ASSERT_TRUE(*flapName(data.standings[i].team));
  }
}

static void test_bad_responses_keep_the_last_good_data() {
  Data data = season();
  const auto before = data.standings.size();
  JsonDocument broken;
  deserializeJson(broken, R"({"tables":[{"entries":[{"team":{"id":"3"},"overall":{"position":"1"}}]}]})");
  TEST_ASSERT_FALSE(readPulseStandings(broken.as<JsonObjectConst>(), data));
  deserializeJson(broken, R"({"error":"maintenance"})");
  TEST_ASSERT_FALSE(readPulseStandings(broken.as<JsonObjectConst>(), data));
  TEST_ASSERT_FALSE(readEspnStandings(broken.as<JsonObjectConst>(), data));
  Matches games{Match{}};
  TEST_ASSERT_FALSE(readPulseMatches(broken.as<JsonObjectConst>(), games));
  TEST_ASSERT_FALSE(readEspnMatches(broken.as<JsonObjectConst>(), games));
  TEST_ASSERT_EQUAL(before, data.standings.size());
  TEST_ASSERT_EQUAL(1, games.size());
}

static void test_kickoff_is_converted_from_uk_time() {
  time_t utc;
  TEST_ASSERT_TRUE(pulseKickoff("2026-12-19 12:30:00", "GMT", utc));
  TEST_ASSERT_EQUAL_INT64(SAT_1230, utc);
  TEST_ASSERT_TRUE(pulseKickoff("2026-09-05 12:30:00", "BST", utc));
  TEST_ASSERT_EQUAL_INT64(1788607800, utc);  // 11:30 UTC
  TEST_ASSERT_FALSE(pulseKickoff("2026-09-05 12:30:00", "CET", utc));
  TEST_ASSERT_FALSE(pulseKickoff("2026-02-30 12:30:00", "GMT", utc));
  TEST_ASSERT_FALSE(pulseKickoff("tomorrow", "GMT", utc));
}

static void test_pulse_matches() {
  const auto live = pulseGames("pulse-live.json");
  TEST_ASSERT_EQUAL(4, live.size());
  TEST_ASSERT_EQUAL_STRING("LIVERPOOL", flapName(live[0].home));
  TEST_ASSERT_EQUAL(int(Phase::secondHalf), int(live[0].phase));
  TEST_ASSERT_EQUAL(67, live[0].minute);
  TEST_ASSERT_EQUAL(2, live[0].homeGoals);
  TEST_ASSERT_EQUAL(1, live[0].awayGoals);
  TEST_ASSERT_EQUAL(1, live[0].awayReds);
  TEST_ASSERT_EQUAL(3, live[0].week);
  TEST_ASSERT_EQUAL(int(Phase::firstHalf), int(live[1].phase));
  TEST_ASSERT_EQUAL(int(Phase::unknown), int(live[2].phase));  // the undocumented "Live" period
  TEST_ASSERT_EQUAL(int(Phase::scheduled), int(live[3].phase));
  TEST_ASSERT_EQUAL(-1, live[3].homeGoals);
  TEST_ASSERT_EQUAL(-1, live[3].minute);

  const auto fixtures = pulseGames("pulse-prematch.json");
  TEST_ASSERT_EQUAL(12, fixtures.size());
  TEST_ASSERT_EQUAL_INT64(SAT_1230, fixtures[0].kickoff);
  const auto results = pulseGames("pulse-recent.json");
  TEST_ASSERT_EQUAL(10, results.size());
  TEST_ASSERT_EQUAL(int(Phase::fullTime), int(results[0].phase));
  TEST_ASSERT_EQUAL(2, results[0].homeGoals);
}

static void test_espn_scoreboard() {
  Matches games;
  TEST_ASSERT_TRUE(readEspnMatches(load("espn-scoreboard.json", false, false).as<JsonObjectConst>(), games));
  TEST_ASSERT_EQUAL(5, games.size());  // the club with no name flap is left out
  TEST_ASSERT_EQUAL_STRING("BRENTFORD", flapName(games[0].home));
  TEST_ASSERT_EQUAL_STRING("NEWCASTLE", flapName(games[0].away));
  TEST_ASSERT_EQUAL_INT64(SAT_1230, games[0].kickoff);
  TEST_ASSERT_EQUAL(int(Phase::secondHalf), int(games[0].phase));
  TEST_ASSERT_EQUAL(91, games[0].minute);  // 90'+1'
  TEST_ASSERT_EQUAL(1, games[0].awayReds);
  TEST_ASSERT_EQUAL(0, games[0].homeReds);
  // Yellow cards survive the production filter (espnFilter): Coventry's 30' booking.
  TEST_ASSERT_EQUAL(0, games[1].homeYellows);
  TEST_ASSERT_EQUAL(1, games[1].awayYellows);
  TEST_ASSERT_TRUE(games[1].cardsSeen);
  TEST_ASSERT_EQUAL(int(Phase::halfTime), int(games[1].phase));
  TEST_ASSERT_EQUAL(int(Phase::firstHalf), int(games[2].phase));  // STATUS_IN_PROGRESS in period 1
  TEST_ASSERT_EQUAL(int(Phase::scheduled), int(games[3].phase));
  TEST_ASSERT_EQUAL(-1, games[3].homeGoals);
  TEST_ASSERT_EQUAL(-1, games[3].minute);
  TEST_ASSERT_EQUAL(int(Phase::fullTime), int(games[4].phase));
  TEST_ASSERT_EQUAL(3, games[4].homeGoals);
}

static void test_espn_standings_match_premierleague() {
  Data pulse, espn;
  TEST_ASSERT_TRUE(readPulseStandings(load("pulse-standings.json", true, true).as<JsonObjectConst>(), pulse));
  TEST_ASSERT_TRUE(readEspnStandings(load("espn-standings.json", false, true).as<JsonObjectConst>(), espn));
  TEST_ASSERT_EQUAL(pulse.standings.size(), espn.standings.size());
  for (size_t i = 0; i < pulse.standings.size(); ++i) {
    const auto &a = pulse.standings[i], &b = espn.standings[i];
    TEST_ASSERT_EQUAL(a.team, b.team);
    TEST_ASSERT_EQUAL(a.position, b.position);
    TEST_ASSERT_EQUAL(a.points, b.points);
    TEST_ASSERT_EQUAL(a.played, b.played);
    TEST_ASSERT_EQUAL(a.goalsFor, b.goalsFor);
    TEST_ASSERT_EQUAL(a.goalsAgainst, b.goalsAgainst);
  }
}

static Match game(Phase phase, int minute, int home, int away, int homeReds = 0, int awayReds = 0) {
  Match match;
  match.home = 14;
  match.away = 3;
  match.kickoff = SAT_1230;
  match.week = 16;
  match.phase = phase;
  match.minute = minute;
  match.homeGoals = home;
  match.awayGoals = away;
  match.homeReds = homeReds;
  match.awayReds = awayReds;
  return match;
}

static void test_games_only_move_forward() {
  Data data;
  const time_t now = SAT_1230 + HOUR;
  TEST_ASSERT_TRUE(merge(data, {game(Phase::secondHalf, 67, 2, 1)}, now));
  TEST_ASSERT_TRUE(data.events.empty());  // nothing flashes for a game first seen in progress
  // An older copy from another CDN node: an earlier half, or an earlier minute in the same half.
  TEST_ASSERT_FALSE(merge(data, {game(Phase::firstHalf, 40, 1, 1)}, now));
  TEST_ASSERT_FALSE(merge(data, {game(Phase::secondHalf, 66, 1, 1)}, now));
  // An unknown status ("Live") changes nothing.
  TEST_ASSERT_FALSE(merge(data, {game(Phase::unknown, 68, 3, 1)}, now));
  TEST_ASSERT_EQUAL(67, data.matches[0].minute);
  TEST_ASSERT_EQUAL(2, data.matches[0].homeGoals);
  TEST_ASSERT_TRUE(data.events.empty());
  // No minute (ESPN at half time) keeps the last one.
  TEST_ASSERT_FALSE(merge(data, {game(Phase::secondHalf, -1, 2, 1)}, now));
  TEST_ASSERT_EQUAL(67, data.matches[0].minute);
  // Full time is final.
  TEST_ASSERT_TRUE(merge(data, {game(Phase::fullTime, 94, 2, 1)}, now));
  TEST_ASSERT_FALSE(merge(data, {game(Phase::secondHalf, 93, 2, 1)}, now));
  TEST_ASSERT_EQUAL(int(Phase::fullTime), int(data.matches[0].phase));
}

static void test_events_come_from_count_changes() {
  Data data;
  const time_t now = SAT_1230;
  merge(data, {game(Phase::scheduled, -1, -1, -1)}, now);
  // The first goal can arrive in the same response as the kick-off.
  merge(data, {game(Phase::firstHalf, 3, 1, 0)}, now);
  TEST_ASSERT_EQUAL(1, data.events.size());
  TEST_ASSERT_EQUAL(int(EventKind::goal), int(data.events[0].kind));
  TEST_ASSERT_EQUAL(14, data.events[0].team);
  TEST_ASSERT_EQUAL(3, data.events[0].minute);
  // The same response again, and a re-issued event (only its type changed upstream), add nothing.
  merge(data, {game(Phase::firstHalf, 3, 1, 0)}, now);
  merge(data, {game(Phase::firstHalf, 4, 1, 0)}, now);
  TEST_ASSERT_EQUAL(1, data.events.size());
  // An away goal, then VAR takes it back, then a red card.
  merge(data, {game(Phase::firstHalf, 20, 1, 1)}, now);
  merge(data, {game(Phase::firstHalf, 22, 1, 0)}, now);
  merge(data, {game(Phase::secondHalf, 58, 1, 0, 0, 1)}, now);
  TEST_ASSERT_EQUAL(4, data.events.size());
  TEST_ASSERT_EQUAL(int(EventKind::goal), int(data.events[1].kind));
  TEST_ASSERT_EQUAL(3, data.events[1].team);
  TEST_ASSERT_EQUAL(int(EventKind::noGoal), int(data.events[2].kind));
  TEST_ASSERT_EQUAL(int(EventKind::redCard), int(data.events[3].kind));
  TEST_ASSERT_EQUAL(3, data.events[3].team);
  TEST_ASSERT_EQUAL(58, data.events[3].minute);
  // A late goal arriving with the full-time whistle still counts.
  merge(data, {game(Phase::fullTime, 95, 2, 0, 0, 1)}, now);
  TEST_ASSERT_EQUAL(5, data.events.size());
  TEST_ASSERT_EQUAL(95, data.events[4].minute);
}

static void test_postponed_and_rescheduled() {
  Data data;
  merge(data, {game(Phase::scheduled, -1, -1, -1)}, SAT_1230 - HOUR);
  TEST_ASSERT_TRUE(merge(data, {game(Phase::postponed, -1, -1, -1)}, SAT_1230 - HOUR));
  auto moved = game(Phase::scheduled, -1, -1, -1);
  moved.kickoff += 30 * 24 * HOUR;
  moved.week = 0;
  TEST_ASSERT_TRUE(merge(data, {moved}, SAT_1230));
  TEST_ASSERT_EQUAL_INT64(moved.kickoff, data.matches[0].kickoff);
  TEST_ASSERT_EQUAL(16, data.matches[0].week);  // a source without matchweeks keeps the known one
}

static void test_prune_keeps_recent_games() {
  Data data = season();
  const auto count = data.matches.size();
  prune(data, SAT_1230);
  TEST_ASSERT_EQUAL(count, data.matches.size());
  prune(data, SAT_1230 + 20 * 24 * HOUR);
  for (const auto &match : data.matches) TEST_ASSERT_EQUAL(int(Phase::scheduled), int(match.phase));
}

static void test_auto_mode_follows_match_windows() {
  Data data = season();
  TEST_ASSERT_EQUAL(int(Mode::table), int(displayMode(Mode::automatic, data, SAT_1230 - HOUR)));
  TEST_ASSERT_EQUAL(int(Mode::live), int(displayMode(Mode::automatic, data, SAT_1230 - 10 * MINUTE)));
  TEST_ASSERT_EQUAL(int(Mode::fixtures), int(displayMode(Mode::fixtures, data, SAT_1230)));
  merge(data, {game(Phase::secondHalf, 70, 0, 0)}, SAT_1230);
  TEST_ASSERT_EQUAL(1, gamesLive(data));
  TEST_ASSERT_EQUAL(int(Mode::live), int(displayMode(Mode::automatic, data, SAT_1230 + 30 * HOUR)));
}

static void test_every_view_resolves_to_flaps() {
  Data data = season();
  merge(data, pulseGames("pulse-live.json"), SAT_1230);
  merge(data, {game(Phase::secondHalf, 104, 12, 3, 1, 0)}, SAT_1230);
  merge(data, {game(Phase::secondHalf, 105, 13, 2, 2, 0)}, SAT_1230 + 10);
  for (uint16_t rows : {1, 2, 4, 6, 21, 35}) {
    for (auto mode : {Mode::automatic, Mode::table, Mode::live, Mode::results, Mode::fixtures}) {
      for (auto stat : {Stat::points, Stat::difference, Stat::goalsFor, Stat::goalsAgainst, Stat::played}) {
        for (time_t now : {SAT_1230 - 2 * HOUR, SAT_1230, SAT_1230 + 20, SAT_1230 + 3 * HOUR}) {
          for (unsigned page = 0; page < 5; ++page) {
            unsigned pages = 0;
            const auto board = render(data, {mode, stat, 43, page, now}, rows, &pages);
            TEST_ASSERT_EQUAL(rows, board.size());
            TEST_ASSERT_TRUE(pages >= 1);
            for (uint16_t row = 0; row < rows; ++row)
              for (unsigned col = 1; col <= 3; ++col)
                TEST_ASSERT_TRUE_MESSAGE(onDrum(board[row][col - 1], row == 0, col), board[row][col - 1].c_str());
          }
        }
      }
    }
  }
}

static void test_table_view() {
  Data data = season();
  unsigned pages = 0;
  auto board = render(data, {Mode::table, Stat::points, 0, 0, SAT_1230 - 2 * HOUR}, 21, &pages);
  TEST_ASSERT_EQUAL(1, pages);
  assertRow(board[0], "MATCHWEEK", "1", "5");
  assertRow(board[1], "NOTT'M FOREST", "4", "1");
  board = render(data, {Mode::table, Stat::difference, 0, 0, 0}, 21);
  assertRow(board[0], "GOAL DIFFERENCE", "", "");
  assertRow(board[20], "HULL CITY", "−4", "2");
  // The highlighted club gets the star where its left digit is free.
  board = render(data, {Mode::table, Stat::goalsFor, 88, 0, 0}, 21);
  assertRow(board[20], "HULL CITY", "#star", "8");
  // A shorter board pages through the table.
  board = render(data, {Mode::table, Stat::points, 0, 3, 0}, 6, &pages);
  TEST_ASSERT_EQUAL(4, pages);
  TEST_ASSERT_EQUAL_STRING(flapName(data.standings[15].team), board[1][0].c_str());
  // Without a header row every row is a club: 3 rows show 3 clubs, and 20 clubs take 7 pages.
  View clubs{Mode::table, Stat::points, 0, 0, 0};
  clubs.header = false;
  board = render(data, clubs, 3, &pages);
  TEST_ASSERT_EQUAL(7, pages);
  TEST_ASSERT_EQUAL_STRING(flapName(data.standings[0].team), board[0][0].c_str());
  TEST_ASSERT_EQUAL_STRING(flapName(data.standings[2].team), board[2][0].c_str());
}

static void test_live_view() {
  Data data = season();
  const time_t now = SAT_1230 + 30 * MINUTE;
  Matches live = pulseGames("pulse-prematch.json");
  live.resize(5);  // Saturday's games
  live[0].phase = Phase::firstHalf;
  live[0].minute = 29;
  live[0].homeGoals = live[0].awayGoals = 0;
  merge(data, live, now - MINUTE);
  live[0].minute = 30;
  live[0].homeGoals = 1;
  merge(data, live, now);

  unsigned pages = 0;
  auto board = render(data, {Mode::automatic, Stat::points, 0, 0, now}, 21, &pages);
  TEST_ASSERT_EQUAL(1, pages);
  assertRow(board[0], "LIVE", "", "");
  assertRow(board[1], "GOAL!", "3", "0");
  assertRow(board[2], "BRENTFORD", "", "1");
  assertRow(board[3], "NEWCASTLE", "", "0");
  assertRow(board[4], "KICK OFF", "15", ":00");
  assertRow(board[5], "BOURNEMOUTH", "", "");
  assertRow(board[13], "KICK OFF", "17", ":30");
  assertRow(board[14], "LIVERPOOL", "", "");
  assertRow(board[16], "", "", "");
  // The flash ends and the status row goes back to the half and minute.
  board = render(data, {Mode::automatic, Stat::points, 0, 0, now + FLASH_SECONDS}, 21);
  assertRow(board[1], "1ST HALF", "3", "0");
  // Today's game lists every game today, in play or still to come, and choosing one shows just it.
  const auto choices = todaysGameLabels(data, now);
  TEST_ASSERT_EQUAL(5, choices.size());
  TEST_ASSERT_EQUAL_STRING("BRENTFORD v NEWCASTLE", choices[0].c_str());
  const uint16_t later = todaysGameHome(data, now, choices[1]);
  TEST_ASSERT_EQUAL(live[1].home, later);
  View one{Mode::live, Stat::points, 0, 0, now};
  one.game = later;
  board = render(data, one, 21);
  assertRow(board[1], "KICK OFF", "15", ":00");
  assertRow(board[2], "BOURNEMOUTH", "", "");
  TEST_ASSERT_EQUAL(0, todaysGameHome(data, now + 24 * HOUR, choices[0]));   // not a game tomorrow
  // Between feed updates the minute counts on with the clock, at most MINUTE_LEAD ahead, and can move in steps.
  const Match &first = *std::find_if(data.matches.begin(), data.matches.end(),
                                     [&](const Match &m) { return m.home == live[0].home && m.away == live[0].away; });
  TEST_ASSERT_EQUAL(30, shownMinute(first, now + 59, 1));
  TEST_ASSERT_EQUAL(32, shownMinute(first, now + 150, 1));
  TEST_ASSERT_EQUAL(30 + MINUTE_LEAD, shownMinute(first, now + 3600, 1));
  TEST_ASSERT_EQUAL(30, shownMinute(first, now + 150, 5));
  // A yellow card (ESPN's count) shows the yellow flap on the club's free left digit for FLASH_SECONDS,
  // without a status-row flash; a repeat of the same count adds nothing.
  // The first ESPN snapshot is a baseline: started mid-match with bookings already made, nothing flashes.
  Matches cards{live[0]};
  cards[0].homeYellows = 2;
  TEST_ASSERT_TRUE(mergeCards(data, cards, now + MINUTE));
  board = render(data, {Mode::live, Stat::points, 0, 0, now + MINUTE + 5}, 21);
  assertRow(board[2], "BRENTFORD", "", "1");
  TEST_ASSERT_EQUAL(0, data.yellows.size());
  cards[0].awayYellows = 1;                   // a new booking after the baseline flashes
  TEST_ASSERT_TRUE(mergeCards(data, cards, now + 2 * MINUTE));
  TEST_ASSERT_FALSE(mergeCards(data, cards, now + 3 * MINUTE));
  board = render(data, {Mode::live, Stat::points, 0, 0, now + 2 * MINUTE + 5}, 21);
  assertRow(board[3], "NEWCASTLE", "c:yellow", "0");
  TEST_ASSERT_EQUAL_STRING("1ST HALF", board[1][0].c_str());
  board = render(data, {Mode::live, Stat::points, 0, 0, now + 2 * MINUTE + FLASH_SECONDS}, 21);
  assertRow(board[3], "NEWCASTLE", "", "0");
  // One rule for both ESPN paths: premierleague.com -> ESPN fallback -> premierleague.com again. The
  // fallback's first counts are a baseline too, premierleague.com's games (no yellows) keep them, and the
  // next booking flashes once.
  {
    Data fallback;
    merge(fallback, {live[1]}, now);                       // a premierleague.com game, no yellows
    Match espn = live[1];
    espn.phase = Phase::firstHalf;
    espn.minute = 10;
    espn.homeGoals = espn.awayGoals = 0;
    espn.homeYellows = 2;
    espn.cardsSeen = true;
    merge(fallback, {espn}, now + MINUTE);                 // ESPN scores: baseline, no flash
    TEST_ASSERT_EQUAL(0, fallback.yellows.size());
    Match pulse = espn;
    pulse.homeYellows = 0;
    pulse.cardsSeen = false;
    pulse.minute = 12;
    merge(fallback, {pulse}, now + 2 * MINUTE);            // back on premierleague.com: counts kept
    TEST_ASSERT_EQUAL(0, fallback.yellows.size());
    espn.homeYellows = 3;
    TEST_ASSERT_TRUE(mergeCards(fallback, {espn}, now + 3 * MINUTE));
    TEST_ASSERT_EQUAL(1, fallback.yellows.size());
  }
  // A fallback snapshot identical to the cached game but for the ESPN baseline (zero bookings) still sets it,
  // so the first booking afterwards flashes.
  {
    Data same;
    Match pulse = live[1];
    pulse.phase = Phase::firstHalf;
    pulse.minute = 10;
    pulse.homeGoals = pulse.awayGoals = 0;
    merge(same, {pulse}, now);
    Match espn = pulse;
    espn.cardsSeen = true;                                 // otherwise identical, zero yellows
    merge(same, {espn}, now + 15);
    TEST_ASSERT_TRUE(same.matches[0].cardsSeen);
    espn.awayYellows = 1;
    merge(same, {espn}, now + 30);
    TEST_ASSERT_EQUAL(1, same.yellows.size());
  }
  // The match log: each change to half, score or cards is a line naming the feed; a baseline says it didn't flash;
  // the log keeps the newest MAX_LOG lines.
  {
    Data logged;
    Match game = live[1];
    game.phase = Phase::firstHalf;
    game.minute = 10;
    game.homeGoals = game.awayGoals = 0;
    merge(logged, {game}, now);
    TEST_ASSERT_EQUAL(0, logged.log.size());                  // a new game: nothing changed yet
    game.minute = 41;
    game.awayReds = 1;
    merge(logged, {game}, now + MINUTE, "premierleague.com");
    TEST_ASSERT_EQUAL(1, logged.log.size());
    TEST_ASSERT_TRUE(logged.log.back().text.find("41': red cards 0-0 -> 0-1 (premierleague.com)") != std::string::npos);
    game.minute = 42;
    merge(logged, {game}, now + 2 * MINUTE, "premierleague.com");
    TEST_ASSERT_EQUAL(1, logged.log.size());                  // the minute alone isn't logged
    game.awayReds = 0;                                        // rescinded by VAR
    merge(logged, {game}, now + 3 * MINUTE, "premierleague.com");
    TEST_ASSERT_TRUE(logged.log.back().text.find("red cards 0-1 -> 0-0") != std::string::npos);
    Match espn = game;
    espn.awayYellows = 2;
    mergeCards(logged, {espn}, now + 4 * MINUTE);
    TEST_ASSERT_TRUE(logged.log.back().text.find("when first seen (ESPN; not flashed)") != std::string::npos);
    // On the ESPN scores fallback the first counts are the same silent baseline, logged as such, even at 0-0;
    // later changes are ordinary lines.
    Data fallback;
    Match first = game;
    merge(fallback, {first}, now, "premierleague.com");
    Match espnGame = first;
    espnGame.cardsSeen = true;
    espnGame.awayYellows = 2;
    merge(fallback, {espnGame}, now + MINUTE, "ESPN");
    TEST_ASSERT_TRUE(fallback.log.back().text.find("yellow cards 0-2 when first seen (ESPN; not flashed)") != std::string::npos);
    TEST_ASSERT_EQUAL(0, fallback.yellows.size());
    espnGame.awayYellows = 3;
    merge(fallback, {espnGame}, now + 2 * MINUTE, "ESPN");
    TEST_ASSERT_TRUE(fallback.log.back().text.find("yellow cards 0-2 -> 0-3 (ESPN)") != std::string::npos);
    Data zero;
    merge(zero, {first}, now, "premierleague.com");
    Match espnZero = first;
    espnZero.cardsSeen = true;
    merge(zero, {espnZero}, now + MINUTE, "ESPN");
    TEST_ASSERT_TRUE(zero.log.back().text.find("yellow cards 0-0 when first seen") != std::string::npos);
    Data early;                                               // first seen on ESPN before kick-off
    Match scheduledEspn = live[1];
    scheduledEspn.cardsSeen = true;
    merge(early, {scheduledEspn}, now - HOUR, "ESPN");
    TEST_ASSERT_FALSE(early.matches[0].cardsSeen);            // no baseline yet, nothing logged
    TEST_ASSERT_EQUAL(0, early.log.size());
    merge(early, {scheduledEspn}, now - HOUR + 15, "ESPN");   // a second reading before kick-off: still none
    TEST_ASSERT_FALSE(early.matches[0].cardsSeen);
    TEST_ASSERT_EQUAL(0, early.log.size());
    scheduledEspn.phase = Phase::firstHalf;
    scheduledEspn.minute = 5;
    scheduledEspn.homeGoals = scheduledEspn.awayGoals = 0;
    scheduledEspn.homeYellows = 1;
    merge(early, {scheduledEspn}, now, "ESPN");               // first in-play reading: the logged baseline
    TEST_ASSERT_TRUE(early.matches[0].cardsSeen);
    bool baseline = false;
    for (const auto &line : early.log) baseline |= line.text.find("yellow cards 1-0 when first seen") != std::string::npos;
    TEST_ASSERT_TRUE(baseline);
    TEST_ASSERT_EQUAL(0, early.yellows.size());
    {                                                         // the cards-only request before kick-off
      Data cardsOnly;
      Match game2 = live[1];                                  // premierleague.com: scheduled
      merge(cardsOnly, {game2}, now - HOUR, "premierleague.com");
      Match espnCards = game2;
      espnCards.cardsSeen = true;
      TEST_ASSERT_FALSE(mergeCards(cardsOnly, {espnCards}, now - 10 * MINUTE));   // scheduled 0-0: no baseline
      TEST_ASSERT_FALSE(cardsOnly.matches[0].cardsSeen);
      game2.phase = espnCards.phase = Phase::firstHalf;
      game2.minute = espnCards.minute = 3;
      game2.homeGoals = game2.awayGoals = espnCards.homeGoals = espnCards.awayGoals = 0;
      merge(cardsOnly, {game2}, now, "premierleague.com");
      espnCards.homeYellows = 1;
      TEST_ASSERT_TRUE(mergeCards(cardsOnly, {espnCards}, now + 30));      // first live reading 1-0: baseline
      TEST_ASSERT_EQUAL(0, cardsOnly.yellows.size());
      TEST_ASSERT_TRUE(cardsOnly.log.back().text.find("yellow cards 1-0 when first seen") != std::string::npos);
      espnCards.homeYellows = 2;
      TEST_ASSERT_TRUE(mergeCards(cardsOnly, {espnCards}, now + 60));      // a later rise flashes
      TEST_ASSERT_EQUAL(1, cardsOnly.yellows.size());
    }
    Data inserted;                                            // a game first seen on ESPN
    merge(inserted, {espnGame}, now, "ESPN");
    TEST_ASSERT_TRUE(inserted.log.back().text.find("when first seen (ESPN; not flashed)") != std::string::npos);
    for (int i = 0; i < 150; ++i) {
      game.homeGoals = i % 2;
      merge(logged, {game}, now + 5 * MINUTE + i, "ESPN");
    }
    TEST_ASSERT_EQUAL(MAX_LOG, logged.log.size());
  }
  // Yellow cards have their own list: a flood of them leaves the goal and red-card history alone.
  const size_t history = data.events.size();
  for (int i = 2; i <= 40; ++i) {
    cards[0].awayYellows = i;
    mergeCards(data, cards, now + 3 * MINUTE + i);
  }
  TEST_ASSERT_EQUAL(history, data.events.size());
  TEST_ASSERT_LESS_OR_EQUAL(24, data.yellows.size());   // capped like the event log
  // A red card: RED CARD flashes on the status row, and the club's free left digit shows the red flap
  // for the rest of the game.
  live[0].minute = 41;
  live[0].awayReds = 1;
  merge(data, live, now + 11 * MINUTE);
  board = render(data, {Mode::live, Stat::points, 0, 0, now + 11 * MINUTE}, 21);
  assertRow(board[1], "RED CARD", "4", "1");
  assertRow(board[3], "NEWCASTLE", "c:red", "0");
  board = render(data, {Mode::live, Stat::points, 0, 0, now + 11 * MINUTE + FLASH_SECONDS}, 21);
  assertRow(board[1], "1ST HALF", "4", "1");
  assertRow(board[3], "NEWCASTLE", "c:red", "0");
  // A board too short for every game pages through them.
  render(data, {Mode::live, Stat::points, 0, 0, now}, 7, &pages);
  TEST_ASSERT_EQUAL(3, pages);
}

static void test_single_game_event_log() {
  Data data;
  merge(data, {game(Phase::scheduled, -1, -1, -1)}, SAT_1230 - HOUR);
  merge(data, {game(Phase::firstHalf, 23, 1, 0)}, SAT_1230 + 23 * MINUTE);
  merge(data, {game(Phase::firstHalf, 41, 1, 1)}, SAT_1230 + 41 * MINUTE);
  merge(data, {game(Phase::secondHalf, 58, 1, 1, 0, 1)}, SAT_1230 + 75 * MINUTE);
  merge(data, {game(Phase::secondHalf, 64, 2, 1, 0, 1)}, SAT_1230 + 81 * MINUTE);
  const auto board = render(data, {Mode::live, Stat::points, 0, 0, SAT_1230 + 90 * MINUTE}, 21);
  // The feed said 64' nine minutes before this render: the display counts on, at most MINUTE_LEAD ahead.
  assertRow(board[1], "2ND HALF", "6", "7");
  assertRow(board[2], "LIVERPOOL", "", "2");
  assertRow(board[3], "ARSENAL", "c:red", "1");   // their red card stays on the free left digit
  assertRow(board[4], "|divider", "|divider", "|divider");
  assertRow(board[5], "GOAL!", "2", "3");
  assertRow(board[6], "LIVERPOOL", "", "");
  assertRow(board[9], "RED CARD", "5", "8");
  assertRow(board[10], "ARSENAL", "", "");
  assertRow(board[11], "GOAL!", "6", "4");
  assertRow(board[13], "", "", "");
  // A short board keeps the newest events.
  const auto shortBoard = render(data, {Mode::live, Stat::points, 0, 0, SAT_1230 + 90 * MINUTE}, 8);
  assertRow(shortBoard[4], "|divider", "|divider", "|divider");
  assertRow(shortBoard[5], "GOAL!", "6", "4");
  assertRow(shortBoard[6], "LIVERPOOL", "", "");
  assertRow(shortBoard[7], "", "", "");
}

static void test_fixtures_and_results_views() {
  Data data = season();
  unsigned pages = 0;
  auto board = render(data, {Mode::fixtures, Stat::points, 0, 0, SAT_1230 - 2 * HOUR}, 21, &pages);
  assertRow(board[0], "FIXTURES", "", "");
  assertRow(board[1], "SATURDAY", "", "");
  assertRow(board[2], "BRENTFORD", "12", ":30");
  assertRow(board[3], "NEWCASTLE", "", "");
  assertRow(board[12], "SUNDAY", "", "");
  TEST_ASSERT_EQUAL(2, pages);
  board = render(data, {Mode::fixtures, Stat::points, 0, 1, SAT_1230 - 2 * HOUR}, 21);
  assertRow(board[1], "MONDAY", "", "");
  assertRow(board[2], "CHELSEA", "20", ":00");
  assertRow(board[4], "SATURDAY", "", "");
  assertRow(board[7], "EVERTON", "15", "?");  // not on a quarter-hour

  board = render(data, {Mode::results, Stat::points, 0, 0, SAT_1230 - 2 * HOUR}, 21, &pages);
  TEST_ASSERT_EQUAL(1, pages);
  assertRow(board[0], "RESULTS", "", "");
  assertRow(board[1], "FULHAM", "", "0");
  assertRow(board[2], "BRENTFORD", "", "2");
  assertRow(board[20], "TOTTENHAM", "", "0");
}

static void test_digits() {
  const std::pair<int, std::array<const char *, 2>> cases[] = {
    {0, {"", "0"}}, {7, {"", "7"}}, {41, {"4", "1"}}, {104, {"10", "4"}}, {199, {"19", "9"}}, {200, {"", "?"}},
    {-1, {"−", "1"}}, {-42, {"−4", "2"}}, {-59, {"−5", "9"}}, {-60, {"", "?"}},
  };
  for (const auto &[value, expected] : cases) {
    const auto shown = digits(value);
    TEST_ASSERT_EQUAL_STRING(expected[0], shown[0].c_str());
    TEST_ASSERT_EQUAL_STRING(expected[1], shown[1].c_str());
    TEST_ASSERT_TRUE(onDrum(shown[0], false, 2) && onDrum(shown[1], false, 3));
  }
}

// The embedded starter layout: 21 rows of name, digit, digit, the first on the header drums.
static void test_starter_board() {
  JsonDocument board;
  TEST_ASSERT_FALSE(bool(deserializeJson(board, STARTER_BOARD)));
  TEST_ASSERT_EQUAL(63, board["cells"].size());
  TEST_ASSERT_EQUAL(4, board["drums"].size());
  for (JsonObjectConst cell : board["cells"].as<JsonArrayConst>()) {
    const int row = cell["row"], column = cell["column"];
    TEST_ASSERT_EQUAL((row - 1) * 3 + column, cell["address"].as<int>());
    TEST_ASSERT_EQUAL(52, board["drums"][cell["drum"].as<const char *>()].size());
    TEST_ASSERT_EQUAL(row == 1, strncmp(cell["drum"] | "", "header_", 7) == 0);
  }
  for (unsigned column = 1; column <= 3; ++column) {
    for (bool header : {false, true}) {
      const char *drum = header ? (column == 1 ? "header_name" : "header_digit") : (column == 1 ? "name" : "digit");
      const JsonArrayConst items = board["drums"][drum];
      for (JsonVariantConst item : items)
        TEST_ASSERT_TRUE(onDrum(item.as<std::string>(), header, column));
    }
  }
}

static void test_season_for() {
  TEST_ASSERT_EQUAL(2026, seasonFor(SAT_1230));
  TEST_ASSERT_EQUAL(2026, seasonFor(1808000000));  // April 2027
  TEST_ASSERT_EQUAL(2027, seasonFor(1817000000));  // August 2027
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_pulse_standings);
  RUN_TEST(test_bad_responses_keep_the_last_good_data);
  RUN_TEST(test_kickoff_is_converted_from_uk_time);
  RUN_TEST(test_pulse_matches);
  RUN_TEST(test_espn_scoreboard);
  RUN_TEST(test_espn_standings_match_premierleague);
  RUN_TEST(test_games_only_move_forward);
  RUN_TEST(test_events_come_from_count_changes);
  RUN_TEST(test_postponed_and_rescheduled);
  RUN_TEST(test_prune_keeps_recent_games);
  RUN_TEST(test_auto_mode_follows_match_windows);
  RUN_TEST(test_every_view_resolves_to_flaps);
  RUN_TEST(test_table_view);
  RUN_TEST(test_live_view);
  RUN_TEST(test_single_game_event_log);
  RUN_TEST(test_fixtures_and_results_views);
  RUN_TEST(test_digits);
  RUN_TEST(test_season_for);
  RUN_TEST(test_starter_board);
  return UNITY_END();
}
