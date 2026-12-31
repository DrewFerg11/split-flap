#include <unity.h>
#include "runtime_timing.h"

using namespace sfctl;
using namespace sfbus;

void setUp() {}
void tearDown() {}

struct TestModule { bool known, moving; };

static void test_poll_intervals() {
  StatusSchedule<4> poll;
  TestModule modules[] = {{}, {true, false}, {true, true}, {false, true}, {}};

  TEST_ASSERT_EQUAL_UINT8(0, poll.next(59, modules));
  TEST_ASSERT_EQUAL_UINT8(2, poll.next(60, modules));
  TEST_ASSERT_EQUAL_UINT8(0, poll.next(119, modules));
  TEST_ASSERT_EQUAL_UINT8(2, poll.next(120, modules));
  TEST_ASSERT_EQUAL_UINT8(1, poll.next(5000, modules));
  TEST_ASSERT_EQUAL_UINT8(2, poll.next(5000, modules));
  TEST_ASSERT_EQUAL_UINT8(0, poll.next(5000, modules));
}

static void test_poll_is_fair_and_handles_clock_wrap() {
  StatusSchedule<64> poll;
  TestModule modules[65]{};
  modules[1] = modules[32] = modules[64] = {true, true};

  poll.defer(1, UINT32_MAX - 29);
  poll.defer(32, UINT32_MAX - 29);
  poll.defer(64, UINT32_MAX - 29);
  TEST_ASSERT_EQUAL_UINT8(0, poll.next(29, modules));
  TEST_ASSERT_EQUAL_UINT8(1, poll.next(30, modules));
  TEST_ASSERT_EQUAL_UINT8(32, poll.next(30, modules));
  TEST_ASSERT_EQUAL_UINT8(64, poll.next(30, modules));
  TEST_ASSERT_EQUAL_UINT8(0, poll.next(30, modules));
  TEST_ASSERT_EQUAL_UINT8(1, poll.next(90, modules));
}

// Module 2 is sent a move and then goes silent (reset or unplugged). Polled the way sfctl::pollStatus
// does it, it must stop counting as moving, so the bus isn't spent on it and the others' idle state shows.
static void test_silent_module_stops_counting_as_moving() {
  StatusSchedule<4> poll;
  TestModule modules[] = {{}, {true, false}, {true, true}, {}, {}};
  uint32_t now = UINT32_MAX - 200;   // across the millis() wrap
  unsigned motionPolls = 0;
  for (int step = 0; step < 100; ++step, now += MOTION_POLL_MS) {
    const uint8_t addr = poll.next(now, modules);
    if (addr != 2) continue;
    ++motionPolls;
    if (poll.missed(addr) && modules[addr].moving) modules[addr].moving = false;
  }
  TEST_ASSERT_FALSE(modules[2].moving);
  // MOTION_POLL_MISSES polls at the motion rate, then the health interval: 100 steps is 6 s, one more poll.
  TEST_ASSERT_EQUAL_UINT(MOTION_POLL_MISSES + 1, motionPolls);
  // Home all flags it again while it is still silent: the first missed poll clears it.
  modules[2].moving = true;
  modules[1].known = false;   // so the next poll due is module 2's
  now += HEALTH_POLL_MS;
  TEST_ASSERT_EQUAL_UINT8(2, poll.next(now, modules));
  TEST_ASSERT_TRUE(poll.missed(2));
}

static void test_a_reply_clears_the_missed_polls() {
  StatusSchedule<4> poll;
  for (int round = 0; round < 3; ++round) {
    for (int i = 1; i < MOTION_POLL_MISSES; ++i) TEST_ASSERT_FALSE(poll.missed(2));
    poll.answered(2);   // a module on a noisy bus that still gets a reply through keeps its state
  }
  for (int i = 1; i < MOTION_POLL_MISSES; ++i) TEST_ASSERT_FALSE(poll.missed(2));
  TEST_ASSERT_TRUE(poll.missed(2));
  TEST_ASSERT_FALSE(poll.missed(3));   // counted per address
  for (int i = 0; i < 1000; ++i) poll.missed(2);   // the count saturates
  TEST_ASSERT_TRUE(poll.missed(2));
  poll.answered(2);
  TEST_ASSERT_FALSE(poll.missed(2));
}

static void test_discovery_keeps_going_while_modules_are_assigned() {
  DiscoveryRounds rounds;
  for (int i = 0; i < 64; i++) {
    for (int j = 0; j < 23; j++) {
      rounds.observe(true, false);
      TEST_ASSERT_TRUE(rounds.retry());
    }
    rounds.observe(true, true);
  }
  rounds.observe(false, false);
  TEST_ASSERT_TRUE(rounds.retry());
  rounds.observe(false, false);
  TEST_ASSERT_TRUE(rounds.quiet());
  TEST_ASSERT_FALSE(rounds.retry());
}

static void test_discovery_bounds_collisions_without_progress() {
  DiscoveryRounds rounds;
  for (int i = 0; i < 24; i++) rounds.observe(true, false);
  TEST_ASSERT_FALSE(rounds.quiet());
  TEST_ASSERT_FALSE(rounds.retry());
}

static void test_home_wait_uses_paced_polls_and_expires() {
  HomeWait wait;
  wait.start(UINT32_MAX - 29);
  TEST_ASSERT_EQUAL(HomeWait::WAITING, wait.next(29));
  TEST_ASSERT_EQUAL(HomeWait::POLL, wait.next(30));
  TEST_ASSERT_EQUAL(HomeWait::WAITING, wait.next(30));
  TEST_ASSERT_EQUAL(HomeWait::POLL, wait.next(90));
  TEST_ASSERT_EQUAL(HomeWait::EXPIRED, wait.next(59970));
}

static void test_home_wait_result() {
  Status s{};
  TEST_ASSERT_EQUAL(HomeWait::WAITING, HomeWait::reply(false, s));
  s.mode = M_HOMING;
  TEST_ASSERT_EQUAL(HomeWait::WAITING, HomeWait::reply(true, s));
  s.mode = M_IDLE;
  s.stop = R_NOHALL;
  TEST_ASSERT_EQUAL(HomeWait::FAILED, HomeWait::reply(true, s));
  s.stop = R_HOMED;
  TEST_ASSERT_EQUAL(HomeWait::HOMED, HomeWait::reply(true, s));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_poll_intervals);
  RUN_TEST(test_poll_is_fair_and_handles_clock_wrap);
  RUN_TEST(test_silent_module_stops_counting_as_moving);
  RUN_TEST(test_a_reply_clears_the_missed_polls);
  RUN_TEST(test_discovery_keeps_going_while_modules_are_assigned);
  RUN_TEST(test_discovery_bounds_collisions_without_progress);
  RUN_TEST(test_home_wait_uses_paced_polls_and_expires);
  RUN_TEST(test_home_wait_result);
  return UNITY_END();
}
