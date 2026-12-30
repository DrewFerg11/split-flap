// How many motors may start at once (lib/sfctl_core start_limit.h).
#include <unity.h>
#include "start_limit.h"

using namespace sfctl;
using namespace sfbus;

void setUp() {}
void tearDown() {}

using Limit = StartLimit<64>;

static void fill(Limit &limit, int modules, int32_t fast, int32_t slow, int32_t ramp) {
  int32_t values[K_COUNT];
  memcpy(values, KEY_DEFAULTS, sizeof values);
  values[K_FAST] = fast;
  values[K_SLOW] = slow;
  values[K_RAMP] = ramp;
  for (int a = 1; a <= modules; ++a) limit.setAll(a, values);
}

static uint32_t total(Limit &limit, int modules, uint8_t cmd, int8_t drive = 0) {
  uint32_t sum = 0;
  for (int a = 1; a <= modules; ++a) sum += limit.loadFor(a, cmd, drive, 0).startMa;
  return sum;
}

static bool together(const StartBudget &budget, int modules, int fast, int slow, int ramp, uint8_t cmd, int8_t drive = 0) {
  Limit limit;
  limit.configure(budget.budgetMa, budget.boardMa);
  fill(limit, modules, fast, slow, ramp);
  return limit.fitsAll(total(limit, modules, cmd, drive), modules);
}

// Starts what fits at 'now'. Returns how many.
static int startSome(Limit &limit, int modules, uint8_t cmd, int8_t drive, uint32_t now) {
  int count = 0;
  for (int a = 1; a <= modules; ++a) {
    if (limit.turning(a)) continue;
    const auto load = limit.loadFor(a, cmd, drive, now);
    if (!limit.fits(a, load, now, modules)) continue;
    limit.started(a, load, now);
    ++count;
  }
  return count;
}

static void test_normal_moves_stay_in_unison() {
  for (int fast = 20; fast <= 50; fast += 10) {
    for (uint8_t cmd : {C_FLAP, C_HOME, C_MOVE, C_REV, C_IDENT}) {
      TEST_ASSERT_TRUE(together(DIRECT_BUDGET, 48, fast, 20, 150, cmd));
      TEST_ASSERT_TRUE(together(MINI_BUDGET, 12, fast, 20, 150, cmd));
    }
  }
  TEST_ASSERT_TRUE(together(DIRECT_BUDGET, 48, 40, 20, 150, C_TEST));
  TEST_ASSERT_TRUE(together(MINI_BUDGET, 12, 100, 20, 150, C_FLAP));   // any ramped speed on a mini
}

static void test_unusual_starts_are_limited() {
  TEST_ASSERT_FALSE(together(DIRECT_BUDGET, 48, 100, 20, 150, C_FLAP));       // fast setting, large display
  TEST_ASSERT_FALSE(together(DIRECT_BUDGET, 48, 40, 20, 150, C_DRIVE, 100));
  TEST_ASSERT_FALSE(together(DIRECT_BUDGET, 48, 40, 20, 150, C_DRIVE, -100));
  TEST_ASSERT_FALSE(together(MINI_BUDGET, 12, 40, 20, 150, C_DRIVE, 100));
  TEST_ASSERT_FALSE(together(MINI_BUDGET, 12, 100, 20, 0, C_FLAP));           // no ramp
  TEST_ASSERT_FALSE(together(MINI_BUDGET, 12, 100, 20, 10, C_FLAP));          // as good as none
  TEST_ASSERT_FALSE(together(MINI_BUDGET, 12, 100, 100, 150, C_FLAP));        // the ramp starts at full duty
  TEST_ASSERT_TRUE(together(MINI_BUDGET, 4, 40, 20, 150, C_DRIVE, 100));
}

static void test_mini_starts_at_most_four() {
  Limit limit;
  limit.configure(MINI_BUDGET.budgetMa, MINI_BUDGET.boardMa);
  fill(limit, 12, 40, 20, 150);
  TEST_ASSERT_EQUAL(4, startSome(limit, 12, C_DRIVE, 100, 1000));
  TEST_ASSERT_EQUAL(0, startSome(limit, 12, C_DRIVE, 100, 1000 + START_WINDOW_MS - 1));
  int started = 4;
  for (uint32_t now = 1000 + START_WINDOW_MS; now < 5000; now += START_WINDOW_MS) {
    const int next = startSome(limit, 12, C_DRIVE, 100, now);
    TEST_ASSERT_LESS_OR_EQUAL(4, next);
    started += next;
  }
  TEST_ASSERT_EQUAL(12, started);
}

static void test_direct_never_passes_its_budget() {
  Limit limit;
  limit.configure(DIRECT_BUDGET.budgetMa, DIRECT_BUDGET.boardMa);
  fill(limit, 48, 40, 20, 150);
  int started = 0;
  for (uint32_t now = 0; now < 5000; now += 10) started += startSome(limit, 48, C_DRIVE, 100, now);
  TEST_ASSERT_LESS_OR_EQUAL(DIRECT_BUDGET.budgetMa, 250 + 48 * MODULE_IDLE_MA + started * MOTOR_RUN_MA);
  TEST_ASSERT_GREATER_THAN(15, started);
  TEST_ASSERT_LESS_THAN(48, started);
  // The rest follow as motors finish.
  for (int a = 1; a <= 48; ++a) limit.heard(a, true, 5000);
  TEST_ASSERT_GREATER_THAN(0, startSome(limit, 48, C_DRIVE, 100, 5000));
}

static void test_one_motor_may_always_run() {
  Limit limit;
  limit.configure(100, 90);
  fill(limit, 3, 40, 20, 150);
  TEST_ASSERT_EQUAL(1, startSome(limit, 3, C_DRIVE, 100, 0));
  TEST_ASSERT_TRUE(limit.fitsAll(440, 1));
  limit.heard(1, true, 10);
  TEST_ASSERT_TRUE(limit.fits(2, limit.loadFor(2, C_DRIVE, 100, 10), 10, 3));
}

static void test_off_means_no_limit() {
  Limit limit;
  fill(limit, 48, 100, 100, 0);
  TEST_ASSERT_FALSE(limit.enabled());
  TEST_ASSERT_TRUE(limit.fitsAll(100000, 48));
  TEST_ASSERT_EQUAL(48, startSome(limit, 48, C_DRIVE, 100, 0));
}

static void test_unknown_settings_assume_the_most() {
  const auto load = motorLoad(C_FLAP, 0, DriveSettings{}, false);
  TEST_ASSERT_EQUAL(MOTOR_START_MA, load.startMa);
  TEST_ASSERT_EQUAL(MOTOR_RUN_MA, load.runMa);
}

static void test_reversing_draws_more() {
  const DriveSettings settings;
  TEST_ASSERT_EQUAL(440, motorLoad(C_DRIVE, -100, settings, false).startMa);
  TEST_ASSERT_EQUAL(880, motorLoad(C_DRIVE, -100, settings, true).startMa);
  TEST_ASSERT_EQUAL(440, motorLoad(C_DRIVE, -128, settings, false).startMa);
}

static void test_home_counts_the_move_to_the_rest_flap() {
  DriveSettings settings{100, 20, 25, 0, 0};
  TEST_ASSERT_EQUAL(440, motorLoad(C_HOME, 0, settings, false).startMa);
  TEST_ASSERT_EQUAL(440, motorLoad(C_HOME, 0, settings, false).runMa);   // the second start comes unannounced
  settings.rest = -1;
  TEST_ASSERT_EQUAL(28, motorLoad(C_HOME, 0, settings, false).startMa);
}

static void test_a_silent_module_is_let_go() {
  Limit limit;
  limit.configure(1000, 0);
  fill(limit, 2, 40, 20, 150);
  limit.started(1, {900, 900}, 0);
  const auto load = limit.loadFor(2, C_DRIVE, 100, 0);
  TEST_ASSERT_FALSE(limit.fits(2, load, LOAD_EXPIRES_MS - 1, 2));
  limit.heard(1, false, 1000);   // still moving
  TEST_ASSERT_FALSE(limit.fits(2, load, LOAD_EXPIRES_MS, 2));
  TEST_ASSERT_TRUE(limit.fits(2, load, LOAD_EXPIRES_MS + 1000, 2));
}

static void test_a_running_motor_still_counts_when_the_command_may_not_replace_it() {
  Limit limit;
  limit.configure(DIRECT_BUDGET.budgetMa, DIRECT_BUDGET.boardMa);
  fill(limit, 48, 20, 12, 150);
  for (int a = 1; a <= 24; ++a) limit.started(a, limit.loadFor(a, C_DRIVE, 100, 0), 0);
  const uint32_t now = START_WINDOW_MS;
  // 24 modules run at full duty. A self-test starts only the other 24.
  for (uint8_t cmd : {C_FLAP, C_TEST, C_IDENT}) {
    TEST_ASSERT_EQUAL(MOTOR_RUN_MA, limit.loadFor(1, cmd, 0, now).startMa);
    TEST_ASSERT_EQUAL(MOTOR_RUN_MA, limit.loadFor(1, cmd, 0, now).runMa);
    TEST_ASSERT_LESS_THAN(MOTOR_RUN_MA, limit.loadFor(25, cmd, 0, now).startMa);
  }
  limit.heard(1, true, now);
  TEST_ASSERT_EQUAL(23, limit.loadFor(1, C_FLAP, 0, now).runMa);
}

static void test_a_new_move_during_a_move_stays_in_unison() {
  Limit limit;
  limit.configure(DIRECT_BUDGET.budgetMa, DIRECT_BUDGET.boardMa);
  fill(limit, 48, 40, 20, 150);
  for (int a = 1; a <= 48; ++a) limit.started(a, limit.loadFor(a, C_FLAP, 0, 0), 0);
  TEST_ASSERT_TRUE(limit.fitsAll(total(limit, 48, C_FLAP), 48));
}

static void test_odd_setting_values() {
  DriveSettings settings;
  settings.fast = INT32_MIN;
  settings.slow = INT32_MAX;
  settings.ramp = INT32_MAX;
  TEST_ASSERT_EQUAL(100, dutyOf(settings.fast));
  TEST_ASSERT_EQUAL(100, dutyOf(settings.slow));
  TEST_ASSERT_EQUAL(MOTOR_START_MA, motorLoad(C_FLAP, 0, settings, false).startMa);
}

static void test_which_commands_start_a_motor() {
  for (uint8_t cmd = 0; cmd < 40; ++cmd) {
    const bool expected = cmd == C_HOME || cmd == C_FLAP || cmd == C_DRIVE || cmd == C_MOVE || cmd == C_REV ||
                          cmd == C_TEST || cmd == C_IDENT;
    TEST_ASSERT_EQUAL(expected, startsMotor(cmd));
  }
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_normal_moves_stay_in_unison);
  RUN_TEST(test_unusual_starts_are_limited);
  RUN_TEST(test_mini_starts_at_most_four);
  RUN_TEST(test_direct_never_passes_its_budget);
  RUN_TEST(test_one_motor_may_always_run);
  RUN_TEST(test_off_means_no_limit);
  RUN_TEST(test_unknown_settings_assume_the_most);
  RUN_TEST(test_reversing_draws_more);
  RUN_TEST(test_home_counts_the_move_to_the_rest_flap);
  RUN_TEST(test_a_silent_module_is_let_go);
  RUN_TEST(test_a_running_motor_still_counts_when_the_command_may_not_replace_it);
  RUN_TEST(test_a_new_move_during_a_move_stays_in_unison);
  RUN_TEST(test_odd_setting_values);
  RUN_TEST(test_which_commands_start_a_motor);
  return UNITY_END();
}
