#include <unity.h>
#include "board_profile.h"

using namespace sfctl::carrier;

void setUp() {}
void tearDown() {}

namespace {

// Steps the switch every 10 ms with a rail that follows it.
struct Bench {
  ModulePower power;
  PowerInputs in;
  uint32_t now = 1000;
  bool shorted = false;   // the rail never rises

  explicit Bench(bool retryWiring) : power(retryWiring) {
    in.inputMv = 12000;
    power.begin(now);
  }
  void step() {
    now += 10;
    power.update(now, in);
    in.moduleMv = power.enabled() && !shorted ? in.inputMv : 0;
  }
  void run(uint32_t ms) { for (uint32_t t = 0; t < ms; t += 10) step(); }
  // Milliseconds until the switch goes on again, or limit.
  uint32_t untilOn(uint32_t limit) {
    uint32_t t = 0;
    for (; t < limit && !power.enabled(); t += 10) step();
    return t;
  }
};

}  // namespace

static void test_board_id_bands() {
  TEST_ASSERT_TRUE(boardFromId(0, false) == Board::rail);
  TEST_ASSERT_TRUE(boardFromId(999, true) == Board::rail);
  TEST_ASSERT_TRUE(boardFromId(1000, true) == Board::unknown);
  TEST_ASSERT_TRUE(boardFromId(1199, true) == Board::unknown);
  TEST_ASSERT_TRUE(boardFromId(1200, true) == Board::mini);
  TEST_ASSERT_TRUE(boardFromId(1340, true) == Board::mini);
  TEST_ASSERT_TRUE(boardFromId(1610, true) == Board::mini);
  TEST_ASSERT_TRUE(boardFromId(1570, false) == Board::unknown);
  TEST_ASSERT_TRUE(boardFromId(1801, true) == Board::unknown);
  TEST_ASSERT_TRUE(boardFromId(2200, false) == Board::unknown);
  TEST_ASSERT_TRUE(boardFromId(2201, false) == Board::direct);
  TEST_ASSERT_TRUE(boardFromId(3000, true) == Board::direct);
}

static void test_direct_monitor_values() {
  TEST_ASSERT_EQUAL_UINT16(3920, DirectMonitor::LIMIT);
  TEST_ASSERT_TRUE(DirectMonitor::configMatches(0x4207));
  TEST_ASSERT_FALSE(DirectMonitor::configMatches(0x4127));   // the chip's reset value
  TEST_ASSERT_TRUE(DirectMonitor::maskMatches(0x8001));
  TEST_ASSERT_TRUE(DirectMonitor::maskMatches(0x8019));      // alert and conversion-ready flags set
  TEST_ASSERT_FALSE(DirectMonitor::maskMatches(0x0000));
  TEST_ASSERT_FALSE(DirectMonitor::maskMatches(0x8003));     // wrong alert polarity
  TEST_ASSERT_UINT16_WITHIN(20, 12000, dividerMv(1091));
  TEST_ASSERT_UINT16_WITHIN(20, 2000, dividerMv(182));
  TEST_ASSERT_EQUAL_UINT16(0, dividerMv(-1));
  TEST_ASSERT_FLOAT_WITHIN(0.001, 3, imonAmps(600));
}

static void test_normal_start_and_commands() {
  Bench b(false);
  TEST_ASSERT_FALSE(b.power.enabled());
  b.step();
  TEST_ASSERT_TRUE(b.power.enabled());
  TEST_ASSERT_FALSE(b.power.up());
  b.run(ModulePower::SETTLE_MS + 50);
  TEST_ASSERT_TRUE(b.power.up());
  b.power.command(PowerCommand::off, b.now);
  TEST_ASSERT_FALSE(b.power.enabled());
  b.run(120000);
  TEST_ASSERT_FALSE(b.power.enabled());
  b.power.command(PowerCommand::on, b.now);
  b.run(400);
  TEST_ASSERT_TRUE(b.power.up());
}

static void test_waits_for_a_good_supply() {
  Bench b(true);
  b.in.inputMv = 10400;
  b.run(1000);
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::inputLow);
  b.in.inputMv = 19000;
  b.run(1000);
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::inputHigh);
  b.in.inputMv = 12000;
  b.in.monitorReady = false;
  b.run(1000);
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::monitor);
  b.in.monitorReady = true;
  b.run(400);
  TEST_ASSERT_TRUE(b.power.up());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::none);
}

static void test_power_cycle_waits_for_the_rail_to_discharge() {
  ModulePower power(false);
  PowerInputs in;
  in.inputMv = 12000;
  uint32_t now = 1000;
  power.begin(now);
  power.update(now, in);
  in.moduleMv = 12000;
  for (int i = 0; i < 40; ++i) power.update(now += 10, in);
  TEST_ASSERT_TRUE(power.up());
  power.command(PowerCommand::cycle, now);
  TEST_ASSERT_FALSE(power.enabled());
  in.moduleMv = 2000;
  power.update(now += 9000, in);
  TEST_ASSERT_FALSE(power.enabled());
  in.moduleMv = 1999;
  power.update(now += 10, in);
  TEST_ASSERT_TRUE(power.enabled());

  power.command(PowerCommand::cycle, now);   // a rail that stays up means the switch didn't open
  in.moduleMv = 12000;
  power.update(now += ModulePower::DISCHARGE_MS - 10, in);
  TEST_ASSERT_FALSE(power.latched());
  power.update(now += 10, in);
  TEST_ASSERT_TRUE(power.latched());
  TEST_ASSERT_TRUE(power.fault() == PowerFault::stuckOn);
}

static void test_over_current_trip_never_restarts_by_itself() {
  Bench b(false);
  b.run(500);
  TEST_ASSERT_TRUE(b.power.up());
  b.in.trip = true;
  b.step();
  TEST_ASSERT_TRUE(b.power.enabled());   // one sample isn't enough
  b.step();
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::tripped);
  b.in.trip = false;
  TEST_ASSERT_EQUAL_UINT32(600000, b.untilOn(600000));
  b.in.inputValid = b.in.monitorReady = false;   // a silent monitor is not an unplugged supply
  b.in.inputMv = 0;
  b.run(10000);
  b.in.inputValid = b.in.monitorReady = true;
  b.in.inputMv = 12000;
  TEST_ASSERT_EQUAL_UINT32(10000, b.untilOn(10000));
  b.power.command(PowerCommand::on, b.now);
  b.run(400);
  TEST_ASSERT_TRUE(b.power.up());
}

static void test_trip_signal_is_ignored_while_it_settles() {
  Bench b(false);
  b.step();
  TEST_ASSERT_TRUE(b.power.enabled());
  b.in.trip = true;
  b.step();
  b.in.trip = false;
  b.run(400);
  TEST_ASSERT_TRUE(b.power.up());
}

static void test_wiring_faults_latch_on_direct_and_retry_on_mini() {
  Bench direct(false);
  direct.shorted = true;
  direct.run(1200);
  TEST_ASSERT_TRUE(direct.power.latched());
  TEST_ASSERT_TRUE(direct.power.fault() == PowerFault::noStart);

  Bench mini(true);
  mini.shorted = true;
  mini.run(1200);
  TEST_ASSERT_FALSE(mini.power.enabled());
  TEST_ASSERT_FALSE(mini.power.latched());
  const uint32_t first = mini.untilOn(200000);
  mini.run(1100);
  const uint32_t second = mini.untilOn(200000);
  mini.run(1100);
  const uint32_t third = mini.untilOn(200000);
  mini.run(1100);
  TEST_ASSERT_UINT32_WITHIN(300, 5000, first);
  TEST_ASSERT_UINT32_WITHIN(300, 15000, second);
  TEST_ASSERT_UINT32_WITHIN(300, 60000, third);
  TEST_ASSERT_TRUE(mini.power.latched());
}

static void test_running_sag() {
  Bench b(false);
  b.run(500);
  b.in.moduleMv = 9000;   // 3 V lost between the supply and the modules
  b.power.update(b.now += 10, b.in);
  TEST_ASSERT_TRUE(b.power.enabled());
  b.power.update(b.now += 10, b.in);
  TEST_ASSERT_TRUE(b.power.latched());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::sagged);
}

static void test_unplugging_clears_a_fault() {
  Bench b(false);
  b.shorted = true;
  b.run(1200);
  TEST_ASSERT_TRUE(b.power.latched());
  b.shorted = false;
  b.in.inputMv = 0;
  b.run(3000);
  b.in.inputMv = 12000;
  b.run(1000);
  TEST_ASSERT_TRUE(b.power.latched());   // too short to be somebody unplugging it
  b.in.inputMv = 0;
  b.run(6000);
  b.in.inputMv = 12000;
  b.run(500);
  TEST_ASSERT_TRUE(b.power.up());
}

static void test_input_loss_returns_but_a_foldback_start_latches_on_direct() {
  Bench b(false);
  b.run(500);
  b.in.inputMv = b.in.moduleMv = 8900;
  b.power.update(b.now += 10, b.in);
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_FALSE(b.power.latched());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::inputLow);
  b.in.inputMv = 12000;
  b.in.moduleMv = 0;
  TEST_ASSERT_TRUE(b.untilOn(6000) < 6000);
  b.in.inputMv = 7000;    // the adapter folds back into a short as soon as it is switched on
  b.in.moduleMv = 1000;
  b.power.update(b.now += 10, b.in);
  TEST_ASSERT_TRUE(b.power.latched());
}

static void test_monitor_loss_switches_off_and_recovers() {
  Bench b(false);
  b.run(500);
  b.in.monitorReady = false;
  b.step();
  TEST_ASSERT_FALSE(b.power.enabled());
  TEST_ASSERT_TRUE(b.power.fault() == PowerFault::monitor);
  b.in.monitorReady = true;
  b.run(6000);
  TEST_ASSERT_TRUE(b.power.up());
}

static void test_restart_keeps_a_latch_and_counts_crashes() {
  Bench b(false);
  b.shorted = true;
  b.run(1200);
  ModulePower after(false);
  after.restore(b.power.memo(), false, true);
  TEST_ASSERT_TRUE(after.latched());
  TEST_ASSERT_TRUE(after.fault() == PowerFault::noStart);
  ModulePower fresh(false);
  fresh.restore(b.power.memo(), true, false);
  TEST_ASSERT_FALSE(fresh.latched());
  fresh.restore(0xffffffff, false, false);
  TEST_ASSERT_FALSE(fresh.latched());

  ModulePower off(false);
  off.command(PowerCommand::off, 0);
  ModulePower stillOff(false);
  stillOff.restore(off.memo(), false, true);
  TEST_ASSERT_TRUE(stillOff.switchedOff());

  uint32_t memo = 0;
  for (int crash = 0; crash < 4; ++crash) {   // each start browns the controller out
    Bench c(true);
    c.power.restore(memo, false, false);
    TEST_ASSERT_FALSE(c.power.latched());
    c.step();
    TEST_ASSERT_TRUE(c.power.enabled());
    memo = c.power.memo();
  }
  ModulePower last(true);
  last.restore(memo, false, false);
  TEST_ASSERT_TRUE(last.latched());
  TEST_ASSERT_TRUE(last.fault() == PowerFault::resets);

  Bench stable(true);
  stable.power.restore(memo - 1, false, false);
  stable.run(ModulePower::STABLE_MS + 1000);
  ModulePower next(true);
  next.restore(stable.power.memo(), false, false);
  TEST_ASSERT_FALSE(next.latched());
}

static void test_time_wraps() {
  Bench b(true);
  b.now = UINT32_MAX - 200;
  b.power.begin(b.now);
  b.run(500);
  TEST_ASSERT_TRUE(b.power.up());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_board_id_bands);
  RUN_TEST(test_direct_monitor_values);
  RUN_TEST(test_normal_start_and_commands);
  RUN_TEST(test_waits_for_a_good_supply);
  RUN_TEST(test_power_cycle_waits_for_the_rail_to_discharge);
  RUN_TEST(test_over_current_trip_never_restarts_by_itself);
  RUN_TEST(test_trip_signal_is_ignored_while_it_settles);
  RUN_TEST(test_wiring_faults_latch_on_direct_and_retry_on_mini);
  RUN_TEST(test_running_sag);
  RUN_TEST(test_unplugging_clears_a_fault);
  RUN_TEST(test_input_loss_returns_but_a_foldback_start_latches_on_direct);
  RUN_TEST(test_monitor_loss_switches_off_and_recovers);
  RUN_TEST(test_restart_keeps_a_latch_and_counts_crashes);
  RUN_TEST(test_time_wraps);
  return UNITY_END();
}
