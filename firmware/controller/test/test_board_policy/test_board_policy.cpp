#include <unity.h>
#include "board_policy.h"

using namespace sfctl::carrier;

void setUp() {}
void tearDown() {}

static void test_power_loss_and_return() {
  Rail rail;
  TEST_ASSERT_TRUE(rail.update(0, false, 0) == RailState::unknown);
  TEST_ASSERT_TRUE(rail.update(10, true, 12000) == RailState::settling);
  TEST_ASSERT_TRUE(rail.update(260, true, 12000) == RailState::on);
  TEST_ASSERT_TRUE(rail.update(261, true, 9400) == RailState::on);
  TEST_ASSERT_TRUE(rail.update(262, true, 8999) == RailState::off);
  TEST_ASSERT_TRUE(rail.update(400, false, 0) == RailState::off);
  TEST_ASSERT_TRUE(rail.update(410, true, 10000) == RailState::off);
  TEST_ASSERT_TRUE(rail.update(500, true, 10500) == RailState::settling);
  TEST_ASSERT_TRUE(rail.update(749, true, 11200) == RailState::settling);
  TEST_ASSERT_TRUE(rail.update(750, true, 12000) == RailState::on);
}

static void test_queued_traffic_is_invalidated_by_rail_loss() {
  uint32_t generation = 0;
  const uint32_t beforeCut = generation;
  TEST_ASSERT_TRUE(permitsBusJob(generation, beforeCut));
  generation = nextPowerGeneration(generation, false);
  TEST_ASSERT_FALSE(permitsBusJob(generation, beforeCut));
  TEST_ASSERT_FALSE(permitsBusJob(generation, generation));
  TEST_ASSERT_EQUAL_UINT32(generation, nextPowerGeneration(generation, false));
  generation = nextPowerGeneration(generation, true);
  TEST_ASSERT_FALSE(permitsBusJob(generation, beforeCut));
  TEST_ASSERT_TRUE(permitsBusJob(generation, generation));
}

static void test_readings_and_fan() {
  const auto shuntless = reading(true, 9600, true, 2, 0);
  TEST_ASSERT_TRUE(shuntless.voltageValid);
  TEST_ASSERT_FALSE(shuntless.currentValid);
  TEST_ASSERT_FLOAT_WITHIN(0.001, 12, shuntless.volts);
  TEST_ASSERT_FALSE(reading(false, 9600, true, 3000, 2500).currentValid);
  TEST_ASSERT_FALSE(reading(true, 9600, false, 3000, 2500).currentValid);
  const auto shunt = reading(true, 9600, true, -3000, 2500);
  TEST_ASSERT_TRUE(shunt.currentValid);
  TEST_ASSERT_FLOAT_WITHIN(0.001, -3, shunt.amps);
  TEST_ASSERT_FLOAT_WITHIN(0.01, -36, shunt.watts);
  TEST_ASSERT_EQUAL(0, fanDuty(true, true, 3499));
  TEST_ASSERT_EQUAL(96, fanDuty(true, true, 3500));
  TEST_ASSERT_EQUAL(255, fanDuty(true, true, 4500));
  TEST_ASSERT_EQUAL(255, fanDuty(true, false, 0));
  TEST_ASSERT_EQUAL(0, fanDuty(false, false, 0));
}

static void test_panel_navigation_and_holds() {
  Panel panel;
  uint32_t clock = 0;
  auto tick = [&](uint32_t elapsed, bool next, bool action) {
    clock += elapsed;
    return panel.update(clock, next, action);
  };
  auto nextPage = [&](uint32_t down) {
    tick(10, true, false);
    tick(25, true, false);
    tick(down, false, false);
    return tick(25, false, false);
  };
  TEST_ASSERT_TRUE(panel.page() == Page::status);
  TEST_ASSERT_TRUE(nextPage(30) == Action::none);
  TEST_ASSERT_TRUE(panel.page() == Page::wifi);
  tick(20, false, true);
  tick(25, false, true);
  TEST_ASSERT_TRUE(tick(4999, false, true) == Action::none);
  TEST_ASSERT_TRUE(tick(1, false, true) == Action::setup);
  TEST_ASSERT_TRUE(tick(5000, false, true) == Action::none);
  tick(10, false, false);
  tick(25, false, false);
  for (int i = 0; i < 4; ++i) nextPage(30);
  TEST_ASSERT_TRUE(panel.page() == Page::test);
  TEST_ASSERT_TRUE(nextPage(30) == Action::nextModule);
  TEST_ASSERT_TRUE(panel.page() == Page::identify);
  TEST_ASSERT_TRUE(nextPage(30) == Action::nextModule);
  TEST_ASSERT_TRUE(nextPage(800) == Action::none);
  TEST_ASSERT_TRUE(panel.page() == Page::reset);
  tick(10, false, true);
  tick(25, false, true);
  TEST_ASSERT_TRUE(tick(9999, false, true) == Action::none);
  TEST_ASSERT_TRUE(tick(1, false, true) == Action::reset);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_power_loss_and_return);
  RUN_TEST(test_queued_traffic_is_invalidated_by_rail_loss);
  RUN_TEST(test_readings_and_fan);
  RUN_TEST(test_panel_navigation_and_holds);
  return UNITY_END();
}
