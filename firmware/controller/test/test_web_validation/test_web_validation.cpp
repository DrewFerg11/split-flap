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

static void test_nudges_are_forward_and_at_most_one_turn() {
  TEST_ASSERT_EQUAL(Action::nudge, parseAction("nudge"));
  JsonDocument body;
  TEST_ASSERT_FALSE(deserializeJson(body, R"({"ok":20,"turn":10856,"over":10857,"zero":0,"back":-20,"part":2.5,"text":"20"})"));
  TEST_ASSERT_EQUAL_INT32(20, nudgeCounts(body["ok"], 10856));
  TEST_ASSERT_EQUAL_INT32(10856, nudgeCounts(body["turn"], 10856));
  for (const char *key : {"over", "zero", "back", "part", "text", "missing"})
    TEST_ASSERT_EQUAL_INT32_MESSAGE(0, nudgeCounts(body[key], 10856), key);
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

static void test_backup_remaps_observed_uids_and_preserves_unmapped_address() {
  JsonDocument document;
  TEST_ASSERT_FALSE(deserializeJson(document, R"({"board":{"cells":[{"address":1},{"address":4}]},
    "map":[{"address":1,"uid":"A"}]})"));
  auto resolve = [](const char *uid) -> uint8_t { return strcmp(uid, "A") == 0 ? 3 : 0; };
  uint8_t mapping[65]{};
  TEST_ASSERT_NULL(remapBoard(document["board"].as<JsonObject>(), document["map"].as<JsonArrayConst>(), 64, mapping, resolve));
  TEST_ASSERT_EQUAL_UINT8(3, mapping[1]);
  TEST_ASSERT_EQUAL_UINT8(3, document["board"]["cells"][0]["address"].as<uint8_t>());
  TEST_ASSERT_EQUAL_UINT8(4, document["board"]["cells"][1]["address"].as<uint8_t>());

  document["map"][0]["uid"] = "B";
  TEST_ASSERT_NOT_NULL(remapBoard(document["board"].as<JsonObject>(), document["map"].as<JsonArrayConst>(), 64, mapping, resolve));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_address_routes_stop_at_controller_limit);
  RUN_TEST(test_nudges_are_forward_and_at_most_one_turn);
  RUN_TEST(test_sparse_settings_require_known_integral_keys);
  RUN_TEST(test_backup_accepts_legacy_integral_values);
  RUN_TEST(test_backup_remaps_observed_uids_and_preserves_unmapped_address);
  return UNITY_END();
}
