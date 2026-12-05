#include <unity.h>
#include "display_model.h"
#include "runtime_timing.h"
#include "web_validation.h"

using namespace sfctl;

void setUp() {}
void tearDown() {}

static void test_uid_storage_and_interrupted_migration() {
  const ModuleUid uid{0x00123456, 0x789abcde, 0xf1234567};
  char text[27];
  uidText(uid, text);
  TEST_ASSERT_EQUAL_STRING("00123456-789abcde-f1234567", text);
  ModuleUid parsed{};
  TEST_ASSERT_TRUE(parseUid(text, parsed));
  TEST_ASSERT_TRUE(parsed == uid);
  TEST_ASSERT_FALSE(parseUid("00000000-00000000-00000000", parsed));
  TEST_ASSERT_FALSE(parseUid("00123456-789a-cdef-f1234567", parsed));
  const UidStorageKey key(uid);
  TEST_ASSERT_EQUAL_STRING("u00123456789a", key.space);
  TEST_ASSERT_EQUAL_STRING("bcdef1234567", key.key);
  TEST_ASSERT_TRUE(migrationAllowed(uid, {}));
  TEST_ASSERT_TRUE(migrationAllowed(uid, uid));
  TEST_ASSERT_FALSE(migrationAllowed({1, 2, 3}, uid));
}

static void test_uid_cells_preserve_identity_in_move_plan() {
  JsonDocument config;
  deserializeJson(config, R"({
    "drums":{"digits":["","1"]},
    "cells":[
      {"row":1,"column":1,"address":3,"drum":"digits","uid":"00000003-00000002-00000001"},
      {"row":2,"column":1,"address":7,"drum":"digits","uid":"00000007-00000002-00000001"}
    ]
  })");
  DisplayModel model;
  TEST_ASSERT_NULL(model.load(config.as<JsonVariantConst>(), 64));
  TEST_ASSERT_TRUE(model.setCell({1, 1}, "1") == CellError::none);
  DisplayMove moves[2];
  TEST_ASSERT_EQUAL(1, model.takePlan(moves));
  const ModuleUid identity{3, 2, 1};
  TEST_ASSERT_TRUE(moves[0].uid == identity);
  TEST_ASSERT_TRUE(model.hasUid(identity));
  config["cells"][1]["uid"] = "00000003-00000002-00000001";
  TEST_ASSERT_EQUAL_STRING("cell UID is repeated", model.load(config.as<JsonVariantConst>(), 64));
  TEST_ASSERT_TRUE(model.hasUid(identity));
}

static void test_backup_preserves_uid_cell_address_placeholder() {
  JsonDocument config, pairs;
  deserializeJson(config, R"({
    "drums":{"digits":["","1"]},
    "cells":[
      {"row":1,"column":1,"address":3,"drum":"digits","uid":"00000003-00000002-00000001"},
      {"row":1,"column":2,"address":7,"drum":"digits"}
    ]
  })");
  deserializeJson(pairs, R"([{"address":3,"uid":"00000003-00000002-00000001"}])");
  uint8_t mapping[65]{};
  TEST_ASSERT_NULL(web::remapBoard(config.as<JsonObject>(), pairs.as<JsonArrayConst>(), 64, mapping,
                                 [](const char *) { return uint8_t(7); }));
  TEST_ASSERT_EQUAL(7, mapping[3]);
  TEST_ASSERT_EQUAL(3, config["cells"][0]["address"].as<unsigned>());
  DisplayModel model;
  TEST_ASSERT_NULL(model.load(config.as<JsonVariantConst>(), 64));
  TEST_ASSERT_EQUAL(1, model.rowForAddress(7, {3, 2, 1}));
}

static void test_slotted_discovery_of_64_modules() {
  constexpr unsigned ROWS = 16, COLUMNS = 4;
  unsigned address = 1, collided = 0;
  uint32_t random = 7;
  for (unsigned column = 0; column < COLUMNS; ++column) {
    bool found[ROWS]{};
    DiscoveryRounds rounds;
    unsigned placed = 0;
    for (unsigned round = 0; rounds.retry() && placed < ROWS && round < 80; ++round) {
      random = random * 1664525u + 1013904223u;
      unsigned counts[sfbus::DISCOVER_SLOTS]{}, owners[sfbus::DISCOVER_SLOTS]{};
      for (unsigned row = 0; row < ROWS; ++row) {
        if (found[row] || (round == 0 && row == 0)) continue;  // one lost reply
        const uint32_t uid[3]{0x001e0000 + row, 0x44332200 + column, 0x5a020302};
        const auto slot = sfbus::discoverSlot(uid, random >> 24);
        ++counts[slot];
        owners[slot] = row;
      }
      unsigned accepted = 0;
      bool heard = false;
      for (unsigned slot = 0; slot < sfbus::DISCOVER_SLOTS; ++slot) {
        heard |= counts[slot] != 0;
        collided += counts[slot] > 1;
        if (counts[slot] != 1 || accepted == 4) continue;  // controller keeps at most four replies
        found[owners[slot]] = true;
        ++accepted;
        ++address;
      }
      placed += accepted;
      rounds.observe(heard, accepted != 0);
    }
    TEST_ASSERT_EQUAL(ROWS, placed);
  }
  TEST_ASSERT_EQUAL(65, address);
  TEST_ASSERT_TRUE(collided > 0);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_uid_storage_and_interrupted_migration);
  RUN_TEST(test_uid_cells_preserve_identity_in_move_plan);
  RUN_TEST(test_backup_preserves_uid_cell_address_placeholder);
  RUN_TEST(test_slotted_discovery_of_64_modules);
  return UNITY_END();
}
