#include <unity.h>
#include "ota_policy.h"

using namespace sfctl::ota;

void setUp() {}
void tearDown() {}

static void test_versions() {
  Version older, newer;
  TEST_ASSERT_TRUE(parseVersion("1.9.0", older));
  TEST_ASSERT_TRUE(parseVersion("1.10.0-rc.2", newer));
  TEST_ASSERT_TRUE(older < newer);
  older = newer;
  TEST_ASSERT_TRUE(parseVersion("1.10.0", newer));
  TEST_ASSERT_TRUE(older < newer);
  TEST_ASSERT_FALSE(parseVersion("dev-452b3", newer));
  TEST_ASSERT_FALSE(parseVersion("1.0", newer));
  TEST_ASSERT_FALSE(parseVersion("1.0.4294967296", newer));
  TEST_ASSERT_FALSE(parseVersion("1.0.0-rc.", newer));
  TEST_ASSERT_FALSE(parseVersion("01.0.0", newer));
}

static void test_catalog_filters_target_channel_and_path() {
  JsonDocument index;
  index["schema"] = 1;
  auto versions = index["components"]["controller"]["versions"].to<JsonArray>();
  for (auto name : {"1.0.0", "1.1.0", "1.2.0-rc.1", "2.0.0", "3.0.0", "4.0.0"}) {
    auto entry = versions.add<JsonObject>();
    entry["version"] = name;
    entry["prerelease"] = strstr(name, "-rc.") != nullptr;
    auto env = entry["envs"]["s3"].to<JsonObject>();
    env["size"] = name[0] == '3' ? 5000 : 1000;
    env["project"] = "controller";
    env["chip"] = name[0] == '4' ? "ESP32-C3" : "ESP32-S3";
    env["ota"] = name[0] == '2' ? "https://example.invalid/file.bin" :
                 std::string("firmware/controller/") + name + "/s3/firmware.bin";
    env["url"] = env["ota"].as<std::string>();
    env["sha256"] = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
  }
  auto choose = [&](const char *installed, bool prereleases) {
    return select(index.as<JsonObjectConst>(), "controller", "s3", "ESP32-S3", installed, prereleases, 4096);
  };
  TEST_ASSERT_EQUAL_STRING("1.1.0", choose("1.0.0", false).version.c_str());
  TEST_ASSERT_EQUAL_STRING("1.2.0-rc.1", choose("1.0.0", true).version.c_str());
  TEST_ASSERT_TRUE(choose("1.2.0", true).url.empty());
  TEST_ASSERT_EQUAL_STRING("1.1.0", choose("dev-0123", false).version.c_str());
  index["schema"] = 2;
  TEST_ASSERT_TRUE(choose("dev-0123", true).url.empty());
}

static void test_hash_and_health() {
  std::array<uint8_t, 32> hash;
  TEST_ASSERT_FALSE(parseHash("1234abcd", hash));
  TEST_ASSERT_FALSE(parseHash("g000000000000000000000000000000000000000000000000000000000000000", hash));
  TEST_ASSERT_TRUE(parseHash("abcd000000000000000000000000000000000000000000000000000000000000", hash));
  TEST_ASSERT_EQUAL_HEX8(0xab, hash[0]);
  TEST_ASSERT_EQUAL_HEX8(0xcd, hash[1]);
  TEST_ASSERT_TRUE(bootDecision(HEALTHY_MS - 1, true, false, false) == BootDecision::wait);
  TEST_ASSERT_TRUE(bootDecision(HEALTHY_MS, true, false, false) == BootDecision::confirm);
  TEST_ASSERT_TRUE(bootDecision(HEALTHY_MS, true, true, false) == BootDecision::wait);
  TEST_ASSERT_TRUE(bootDecision(HEALTHY_MS, true, true, true) == BootDecision::confirm);
  TEST_ASSERT_TRUE(bootDecision(ROLLBACK_MS, false, true, true) == BootDecision::rollback);
  TEST_ASSERT_TRUE(bootDecision(ROLLBACK_MS, true, true, false) == BootDecision::rollback);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_versions);
  RUN_TEST(test_catalog_filters_target_channel_and_path);
  RUN_TEST(test_hash_and_health);
  return UNITY_END();
}
