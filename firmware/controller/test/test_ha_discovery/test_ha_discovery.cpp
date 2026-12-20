#include <unity.h>
#include "ha_discovery.h"

using namespace sfctl::ha;

void setUp() {}
void tearDown() {}

static void test_discovery_types() {
  const Device device{"split-flap-123456", "Display", "Controller", "dev", "http://flap.local/"};
  const Type types[] = {Type::sensor, Type::binarySensor, Type::select, Type::toggle, Type::button,
                        Type::number, Type::text, Type::update};
  const char *names[] = {"sensor", "binary_sensor", "select", "switch", "button", "number", "text", "update"};
  for (unsigned i = 0; i < sizeof types / sizeof types[0]; ++i) {
    const bool readable = i != 4;
    const bool writable = i >= 2;
    JsonDocument options, actual, expected;
    options["icon"] = "mdi:train";
    options["help"] = "shown on the web page only";
    discover(actual.to<JsonObject>(), types[i], device, "example", "Example", readable, writable,
             options.as<JsonObjectConst>());
    deserializeJson(expected, R"({
      "icon":"mdi:train","name":"Example","unique_id":"split-flap-123456_example",
      "availability_topic":"split-flap/split-flap-123456/availability",
      "device":{"identifiers":["split-flap-123456"],"name":"Display","manufacturer":"split-flap",
      "model":"Controller","sw_version":"dev","configuration_url":"http://flap.local/"}
    })");
    if (readable) expected["state_topic"] = "split-flap/split-flap-123456/example/state";
    if (writable) expected["command_topic"] = "split-flap/split-flap-123456/example/set";
    if (i == 4) expected["payload_press"] = "PRESS";
    if (types[i] == Type::update) expected["payload_install"] = "INSTALL";
    TEST_ASSERT_TRUE(expected.as<JsonVariantConst>() == actual.as<JsonVariantConst>());
    const std::string topic = std::string("homeassistant/") + names[i] + "/split-flap-123456/example/config";
    TEST_ASSERT_EQUAL_STRING(topic.c_str(), discoveryTopic(types[i], device.id, "example").c_str());
  }
}

static void test_topic_ids_and_reconnect() {
  TEST_ASSERT_TRUE(validId("app_mode1"));
  TEST_ASSERT_FALSE(validId("a/#"));
  TEST_ASSERT_FALSE(validId(""));
  Backoff retry;
  TEST_ASSERT_TRUE(retry.ready(0));
  retry.failed(UINT32_MAX - 499);
  TEST_ASSERT_FALSE(retry.ready(499));
  TEST_ASSERT_TRUE(retry.ready(500));
  retry.failed(500);
  TEST_ASSERT_FALSE(retry.ready(2499));
  TEST_ASSERT_TRUE(retry.ready(2500));
  for (int i = 0; i < 10; ++i) retry.failed(0);
  TEST_ASSERT_FALSE(retry.ready(59999));
  TEST_ASSERT_TRUE(retry.ready(60000));
  retry.reset();
  TEST_ASSERT_TRUE(retry.ready(0));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_discovery_types);
  RUN_TEST(test_topic_ids_and_reconnect);
  return UNITY_END();
}
