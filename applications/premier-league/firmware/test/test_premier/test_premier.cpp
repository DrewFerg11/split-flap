#include <unity.h>

#include <cstdlib>
#include <fstream>
#include "league.h"

using namespace epl;

void setUp() {}
void tearDown() {}

static Data fixture() {
  Data data;
  for (const bool standings : {true, false}) {
    JsonDocument document;
    std::ifstream input(standings ? "test/fixtures/standings.json" : "test/fixtures/matches.json");
    auto filter = responseFilter(standings);
    TEST_ASSERT_FALSE(bool(deserializeJson(document, input, DeserializationOption::Filter(filter))));
    auto root = document.as<JsonObjectConst>();
    TEST_ASSERT_TRUE(standings ? readStandings(root, data) : readMatches(root, data));
  }
  return data;
}

static void test_every_mode_and_board_size_resolves_to_flaps() {
  setenv("TZ", "GMT0BST,M3.5.0/1,M10.5.0/2", 1);
  tzset();
  const auto data = fixture();
  for (uint16_t rows : {1, 6, 21, 35}) {
    for (auto mode : {Mode::automatic, Mode::table, Mode::live, Mode::fixtures}) {
      for (auto stat : {Stat::points, Stat::difference, Stat::played}) {
        for (unsigned page = 0; page < 4; ++page) {
          for (uint16_t row = 1; row <= rows; ++row) {
            const auto targets = renderRow(data, mode, stat, row, rows, page, "ARSENAL");
            for (unsigned col = 1; col <= targets.size(); ++col)
              TEST_ASSERT_TRUE_MESSAGE(onDrum(targets[col - 1], row == 1, col), targets[col - 1].c_str());
          }
        }
      }
    }
  }
  TEST_ASSERT_EQUAL_STRING("EVERTON", renderRow(data, Mode::table, Stat::points, 2, 6, 1)[0].c_str());
  TEST_ASSERT_EQUAL_STRING("LIVE", renderRow(data, Mode::automatic, Stat::points, 1, 21, 0)[0].c_str());
  TEST_ASSERT_EQUAL_STRING("17", renderRow(data, Mode::fixtures, Stat::points, 2, 6, 0)[1].c_str());
  TEST_ASSERT_EQUAL_STRING(":30", renderRow(data, Mode::fixtures, Stat::points, 2, 6, 0)[2].c_str());
}

static void test_digit_limits_and_team_mapping() {
  TEST_ASSERT_EQUAL_STRING("−5", digits(-59)[0].c_str());
  TEST_ASSERT_EQUAL_STRING("?", digits(-60)[1].c_str());
  TEST_ASSERT_EQUAL_STRING("19", digits(199)[0].c_str());
  TEST_ASSERT_EQUAL_STRING("?", digits(200)[1].c_str());
  TEST_ASSERT_EQUAL_STRING("MAN UNITED", clubName("Manchester United FC").c_str());
  TEST_ASSERT_EQUAL_STRING("NOTT'M FOREST", clubName("Nottingham Forest FC").c_str());
  TEST_ASSERT_TRUE(clubName("Wolverhampton Wanderers FC").empty());
}

static void test_invalid_fetch_preserves_last_good_data() {
  auto cache = fixture();
  JsonDocument rejected;
  deserializeJson(rejected, R"({"matches":[{"status":"IN_PLAY"}]})");
  TEST_ASSERT_FALSE(readMatches(rejected.as<JsonObjectConst>(), cache));
  TEST_ASSERT_EQUAL(3, cache.matches.size());
  TEST_ASSERT_EQUAL(1, gamesLive(cache));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_every_mode_and_board_size_resolves_to_flaps);
  RUN_TEST(test_digit_limits_and_team_mapping);
  RUN_TEST(test_invalid_fetch_preserves_last_good_data);
  return UNITY_END();
}
