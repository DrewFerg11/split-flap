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
    auto env = entry["envs"]["controller"].to<JsonObject>();
    env["size"] = name[0] == '3' ? 5000 : 1000;
    env["project"] = "controller";
    env["chip"] = name[0] == '4' ? "ESP32-C3" : "ESP32-S3";
    env["ota"] = name[0] == '2' ? "https://example.invalid/file.bin" :
                 std::string("firmware/controller/") + name + "/controller/firmware.bin";
    env["url"] = env["ota"].as<std::string>();
    env["sha256"] = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
  }
  auto choose = [&](const char *installed, bool prereleases) {
    return select(index.as<JsonObjectConst>(), "controller", "controller", "ESP32-S3", installed, prereleases, 4096);
  };
  TEST_ASSERT_EQUAL_STRING("1.1.0", choose("1.0.0", false).version.c_str());
  TEST_ASSERT_EQUAL_STRING("1.2.0-rc.1", choose("1.0.0", true).version.c_str());
  TEST_ASSERT_TRUE(choose("1.2.0", true).url.empty());
  TEST_ASSERT_EQUAL_STRING("1.1.0", choose("dev-0123", false).version.c_str());
  index["schema"] = 2;
  TEST_ASSERT_TRUE(choose("dev-0123", true).url.empty());
}

static void addApp(JsonObject components, const char *project, const char *name, const char *version,
                   bool prerelease, const char *board = "controller", const char *chip = "ESP32-S3") {
  if (name) components[project]["name"] = name;
  auto entry = components[project]["versions"].add<JsonObject>();
  entry["version"] = version;
  entry["prerelease"] = prerelease;
  auto env = entry["envs"][board].to<JsonObject>();
  const auto path = std::string("firmware/") + project + "/" + version + "/" + board + "/firmware.bin";
  env["size"] = 1000;
  env["project"] = project;
  env["chip"] = chip;
  env["ota"] = path;
  env["url"] = path;
  env["sha256"] = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
}

static void test_apps_for_this_board() {
  JsonDocument index;
  index["schema"] = 1;
  auto components = index["components"].to<JsonObject>();
  addApp(components, "controller", "Split-flap controller firmware", "1.0.0", false);
  addApp(components, "controller", "Split-flap controller firmware", "1.1.0-rc.1", true);
  addApp(components, "premier-league", "Premier League display", "0.1.0", true);
  addApp(components, "word-clock", nullptr, "1.0.0", false);
  addApp(components, "other-board", "Other board", "1.0.0", false, "devkit");
  addApp(components, "other-chip", "Other chip", "1.0.0", false, "controller", "ESP32-C3");
  addApp(components, "Bad_Name", "Bad name", "1.0.0", false);
  components["module"]["versions"].add<JsonObject>()["version"] = "1.0.0";
  components["premier-league"]["versions"][0]["controller"] = "0.1.0-rc.5+";
  components["word-clock"]["versions"][0]["controller"] = "not a version";

  auto stable = selectApps(index.as<JsonObjectConst>(), "controller", "ESP32-S3", false, 4096);
  TEST_ASSERT_EQUAL(2, stable.size());
  TEST_ASSERT_EQUAL_STRING("Split-flap controller firmware", stable[0].name.c_str());
  TEST_ASSERT_EQUAL_STRING("1.0.0", stable[0].image.version.c_str());
  TEST_ASSERT_EQUAL_STRING("controller", stable[0].image.project.c_str());
  TEST_ASSERT_FALSE(stable[0].prerelease);
  TEST_ASSERT_EQUAL_STRING("word-clock", stable[1].name.c_str());  // no name: the project
  TEST_ASSERT_EQUAL_STRING("", stable[1].controller.c_str());          // not a version: left out
  TEST_ASSERT_EQUAL_STRING("", stable[0].controller.c_str());          // the catalog doesn't say
  TEST_ASSERT_EQUAL_STRING("https://drewferg11.github.io/split-flap/firmware/word-clock/1.0.0/controller/firmware.bin",
                           stable[1].image.url.c_str());

  auto all = selectApps(index.as<JsonObjectConst>(), "controller", "ESP32-S3", true, 4096);
  TEST_ASSERT_EQUAL(3, all.size());
  TEST_ASSERT_EQUAL_STRING("premier-league", all[0].project.c_str());
  TEST_ASSERT_TRUE(all[0].prerelease);
  TEST_ASSERT_EQUAL_STRING("0.1.0-rc.5+", all[0].controller.c_str());
  TEST_ASSERT_EQUAL_STRING("1.1.0-rc.1", all[1].image.version.c_str());
  TEST_ASSERT_TRUE(all[1].prerelease);
  TEST_ASSERT_TRUE(selectApps(index.as<JsonObjectConst>(), "controller", "ESP32-S3", true, 500).empty());
  index["schema"] = 2;
  TEST_ASSERT_TRUE(selectApps(index.as<JsonObjectConst>(), "controller", "ESP32-S3", true, 4096).empty());
}

static void addModule(JsonArray versions, const char *name, bool prerelease, const char *env, uint16_t chip,
                      uint16_t revision, uint32_t number, uint32_t size = 14000) {
  JsonObject entry;
  for (JsonObject existing : versions)
    if (!strcmp(existing["version"] | "", name)) entry = existing;
  if (entry.isNull()) {
    entry = versions.add<JsonObject>();
    entry["version"] = name;
    entry["prerelease"] = prerelease;
  }
  auto update = entry["images"][env]["update"].to<JsonObject>();
  update["url"] = std::string("firmware/module/") + name + "/" + env + "/application.sfp";
  update["size"] = size;
  update["sha256"] = "abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789";
  update["version"] = number;
  update["chip_id"] = chip;
  update["revision_id"] = revision;
}

static void test_module_images_newest_per_chip_and_revision() {
  JsonDocument index;
  index["schema"] = 1;
  auto versions = index["components"]["module"]["versions"].to<JsonArray>();
  addModule(versions, "1.0.0", false, "app-stm32", 0x466, 2, 0x01000000);
  addModule(versions, "1.0.0", false, "app-py32", 0x1000, 3, 0x01000000);
  addModule(versions, "1.2.0", false, "app-py32", 0x1000, 3, 0x01020000);
  addModule(versions, "1.3.0-rc.1", true, "app-py32", 0x1000, 3, 0x01030001);
  addModule(versions, "1.1.0", false, "app-stm32", 0x466, 2, 0x01010000, 999999);   // too large: ignored
  const auto stable = selectModules(index.as<JsonObjectConst>(), false, 64 * 1024 + 20);
  TEST_ASSERT_EQUAL(2, stable.size());
  for (const auto &image : stable) {
    if (image.chip == 0x466) {
      TEST_ASSERT_EQUAL_STRING("1.0.0", image.version.c_str());
      TEST_ASSERT_EQUAL_STRING("app-stm32-1.0.0.sfp", image.name.c_str());
      TEST_ASSERT_EQUAL(2, image.revision);
    } else {
      TEST_ASSERT_EQUAL_STRING("1.2.0", image.version.c_str());
      TEST_ASSERT_EQUAL_HEX32(0x01020000, image.number);
      TEST_ASSERT_EQUAL_STRING(
          "https://drewferg11.github.io/split-flap/firmware/module/1.2.0/app-py32/application.sfp", image.url.c_str());
    }
  }
  const auto withPrereleases = selectModules(index.as<JsonObjectConst>(), true, 64 * 1024 + 20);
  for (const auto &image : withPrereleases)
    if (image.chip == 0x1000) TEST_ASSERT_EQUAL_STRING("1.3.0-rc.1", image.version.c_str());
}

static void test_module_images_reject_bad_entries() {
  JsonDocument index;
  index["schema"] = 1;
  auto versions = index["components"]["module"]["versions"].to<JsonArray>();
  addModule(versions, "2.0.0", false, "app-py32", 0x1000, 3, 0x02000000);
  versions[0]["images"]["app-py32"]["update"]["url"] = "https://example.invalid/x.sfp";   // must be the release path
  addModule(versions, "2.1.0", false, "app-stm32", 0x466, 2, 0x02010000);
  versions[1]["images"]["app-stm32"]["update"]["sha256"] = "1234";                          // bad hash
  TEST_ASSERT_EQUAL(0, selectModules(index.as<JsonObjectConst>(), false, 64 * 1024 + 20).size());
  index["schema"] = 2;
  TEST_ASSERT_EQUAL(0, selectModules(index.as<JsonObjectConst>(), true, 64 * 1024 + 20).size());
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

static void test_update_count_url() {
  const auto path = countPath("controller", "0.1.0-rc.7", "controller");
  TEST_ASSERT_EQUAL_STRING("ota/controller/0.1.0-rc.7/controller", path.c_str());
  TEST_ASSERT_EQUAL_STRING("https://split-flap.goatcounter.com/count", COUNT_URL);
  TEST_ASSERT_EQUAL_STRING("https://example.invalid/count?p=ota/controller/0.1.0-rc.7/controller"
                           "&t=ota/controller/0.1.0-rc.7/controller&e=true",
                           countUrl("https://example.invalid/count", path).c_str());
  TEST_ASSERT_TRUE(countUrl("", path).empty());   // built without counts
  TEST_ASSERT_TRUE(countUrl(nullptr, path).empty());
  TEST_ASSERT_TRUE(countUrl(COUNT_URL, "").empty());
  TEST_ASSERT_TRUE(countUrl(COUNT_URL, countPath("module", "1.0.0", "app py32")).empty());
  TEST_ASSERT_TRUE(countUrl(COUNT_URL, countPath("module", "1.0.0", "a&e=x")).empty());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_update_count_url);
  RUN_TEST(test_versions);
  RUN_TEST(test_catalog_filters_target_channel_and_path);
  RUN_TEST(test_hash_and_health);
  RUN_TEST(test_apps_for_this_board);
  RUN_TEST(test_module_images_newest_per_chip_and_revision);
  RUN_TEST(test_module_images_reject_bad_entries);
  return UNITY_END();
}
