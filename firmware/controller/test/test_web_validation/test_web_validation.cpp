#include <unity.h>
#include "web_validation.h"

using namespace sfctl::web;
using namespace sfbus;

void setUp() {}
void tearDown() {}

static void test_address_routes_stop_at_controller_limit() {
  uint8_t address = 0;
  const char *suffix = nullptr;
  TEST_ASSERT_TRUE(moduleRoute("/api/modules/64/settings", 64, address, suffix));
  TEST_ASSERT_EQUAL_UINT8(64, address);
  TEST_ASSERT_EQUAL_STRING("settings", suffix);
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/65/home", 64, address, suffix));
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/255/home", 247, address, suffix));
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/0/home", 64, address, suffix));
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/1/", 64, address, suffix));
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/-1/home", 64, address, suffix));
  TEST_ASSERT_FALSE(moduleRoute("/api/modules/6a/home", 64, address, suffix));
  TEST_ASSERT_EQUAL(Action::home, parseAction("home"));
  TEST_ASSERT_EQUAL(Action::invalid, parseAction("home/extra"));
}

static void test_sparse_settings_require_known_integral_keys() {
  JsonDocument config;
  int32_t values[K_COUNT]{};
  bool present[K_COUNT]{};
  TEST_ASSERT_FALSE(deserializeJson(config, "{\"rest\":-1,\"flaps\":52,\"fast\":75}"));
  TEST_ASSERT_TRUE(readSettings(config.as<JsonObjectConst>(), values, present));
  TEST_ASSERT_EQUAL_INT32(-1, values[K_REST]);
  TEST_ASSERT_EQUAL_INT32(75, values[K_FAST]);
  TEST_ASSERT_TRUE(present[K_FLAPS]);
  TEST_ASSERT_FALSE(present[K_SLOW]);

  config["flaps"] = 65;
  TEST_ASSERT_FALSE(readSettings(config.as<JsonObjectConst>(), values, present));
  config["flaps"] = 52;
  config["fast"] = 5.5;
  TEST_ASSERT_FALSE(readSettings(config.as<JsonObjectConst>(), values, present));
  config["fast"] = 75;
  config["unexpected"] = 0;
  TEST_ASSERT_FALSE(readSettings(config.as<JsonObjectConst>(), values, present));
}

static void test_backup_accepts_legacy_integral_values() {
  JsonDocument config;
  TEST_ASSERT_FALSE(deserializeJson(config, "{\"foff\":300001}"));
  int32_t values[K_COUNT]{};
  bool present[K_COUNT]{};
  TEST_ASSERT_FALSE(readSettings(config.as<JsonObjectConst>(), values, present));
  TEST_ASSERT_TRUE(readSettings(config.as<JsonObjectConst>(), values, present, false));
  TEST_ASSERT_EQUAL_INT32(300001, values[K_FOFF]);
  config["foff"] = "300001";
  TEST_ASSERT_FALSE(readSettings(config.as<JsonObjectConst>(), values, present, false));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_address_routes_stop_at_controller_limit);
  RUN_TEST(test_sparse_settings_require_known_integral_keys);
  RUN_TEST(test_backup_accepts_legacy_integral_values);
  return UNITY_END();
}
