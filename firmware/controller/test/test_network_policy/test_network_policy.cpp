#include <unity.h>
#include <stdlib.h>
#include <time.h>
#include "network_policy.h"
#include "network_serial.h"

using namespace sfctl;

void setUp() {}
void tearDown() {}

static void test_retry_timing() {
  NetworkPolicy policy;
  const uint32_t started = UINT32_MAX - 500;
  policy.reset(started);
  TEST_ASSERT_TRUE(policy.retryDue(started));
  uint32_t now = started;
  const uint32_t delays[] = {1000, 2000, 4000, 8000, 16000, 16000};
  for (uint32_t delay : delays) {
    policy.failed(now);
    TEST_ASSERT_FALSE(policy.retryDue(now + delay - 1));
    now += delay;
    TEST_ASSERT_TRUE(policy.retryDue(now));
  }
  policy.reset(now);
  policy.failed(now);
  TEST_ASSERT_TRUE(policy.retryDue(now + 1000));
}

// The hotspot is an open network: a saved network must never bring it up by dropping out.
static void test_hotspot_stays_closed_beside_a_saved_network() {
  TEST_ASSERT_TRUE(NetworkPolicy::portalWanted(false, false));   // nothing saved: the only way in
  TEST_ASSERT_FALSE(NetworkPolicy::portalWanted(false, true));   // saved network lost: keep retrying it
  TEST_ASSERT_TRUE(NetworkPolicy::portalWanted(true, true));     // the SETUP / BOOT button or the panel
  TEST_ASSERT_TRUE(NetworkPolicy::portalWanted(true, false));

  NetworkPolicy policy;
  uint32_t now = 0;
  policy.reset(now);
  for (int tries = 0; tries < 400; ++tries) {   // well over an hour of failed joins
    TEST_ASSERT_FALSE(NetworkPolicy::portalWanted(false, true));
    policy.failed(now);
    now += 16000;
    TEST_ASSERT_TRUE(policy.retryDue(now));     // and the saved network is still retried
  }
}

static void test_hotspot_opened_by_hand_closes_when_unused() {
  const uint32_t used = UINT32_MAX - 1000;      // across the millis() wrap
  TEST_ASSERT_FALSE(NetworkPolicy::portalIdle(used + NetworkPolicy::PORTAL_IDLE_MS - 1, used, true));
  TEST_ASSERT_TRUE(NetworkPolicy::portalIdle(used + NetworkPolicy::PORTAL_IDLE_MS, used, true));
  // With no saved network there is nothing to go back to: the hotspot stays.
  TEST_ASSERT_FALSE(NetworkPolicy::portalIdle(used + 10 * NetworkPolicy::PORTAL_IDLE_MS, used, false));
}

static void test_startup_hold_requires_release_before_factory_reset() {
  SetupHold hold(true);
  TEST_ASSERT_FALSE(hold.update(15000, true));
  TEST_ASSERT_FALSE(hold.update(15001, false));
  TEST_ASSERT_FALSE(hold.update(15002, true));
  TEST_ASSERT_FALSE(hold.update(25001, true));
  TEST_ASSERT_TRUE(hold.update(25002, true));
  TEST_ASSERT_FALSE(hold.update(35003, true));
}

static void test_uk_time_at_both_dst_boundaries() {
#ifdef _WIN32
  TEST_IGNORE_MESSAGE("This test requires a host with POSIX TZ rules");
#else
  setenv("TZ", "GMT0BST,M3.5.0/1,M10.5.0", 1);
  tzset();
  // 2026-03-29 and 2026-10-25 at 01:00 UTC.
  const time_t seconds[] = {1774745999, 1774746000, 1792889999, 1792890000};
  const int hours[] = {0, 2, 1, 1};
  const int daylight[] = {0, 1, 1, 0};
  for (int i = 0; i < 4; ++i) {
    struct tm local{};
    TEST_ASSERT_NOT_NULL(localtime_r(&seconds[i], &local));
    TEST_ASSERT_EQUAL_INT(hours[i], local.tm_hour);
    TEST_ASSERT_EQUAL_INT(daylight[i], local.tm_isdst);
  }
  unsetenv("TZ");
  tzset();
#endif
}

static void test_serial_discriminates_console_and_improv() {
  NetworkSerial decoder;
  std::string console;
  unsigned frames = 0;
  auto text = [&](uint8_t byte) { console += char(byte); };
  auto packet = [&](uint8_t version, uint8_t type, const uint8_t *data, size_t len, bool checksum) {
    TEST_ASSERT_EQUAL_UINT8(1, version);
    TEST_ASSERT_EQUAL_UINT8(3, type);
    TEST_ASSERT_EQUAL_UINT(2, len);
    TEST_ASSERT_EQUAL_UINT8(3, data[0]);
    TEST_ASSERT_EQUAL(frames == 0, checksum);
    ++frames;
  };
  decoder.feed('I', true, text, packet);
  decoder.feed('D', true, text, packet);
  TEST_ASSERT_EQUAL_STRING("ID", console.c_str());
  uint8_t bytes[] = {'I','M','P','R','O','V',1,3,2,3,0,0};
  for (unsigned i = 0; i + 1 < sizeof bytes; ++i) bytes[sizeof bytes - 1] += bytes[i];
  for (uint8_t byte : bytes) decoder.feed(byte, true, text, packet);
  bytes[sizeof bytes - 1]++;
  for (uint8_t byte : bytes) decoder.feed(byte, true, text, packet);
  TEST_ASSERT_EQUAL_UINT(2, frames);
  TEST_ASSERT_EQUAL_STRING("ID", console.c_str());
}

static void test_credential_length_prefix_is_bounded() {
  const uint8_t body[] = {3,'A','b','C',0};
  const uint8_t *at = body;
  size_t length = sizeof body;
  std::string field;
  TEST_ASSERT_TRUE(readCredential(field, at, length));
  TEST_ASSERT_EQUAL_STRING("AbC", field.c_str());
  TEST_ASSERT_TRUE(readCredential(field, at, length));
  TEST_ASSERT_EQUAL_UINT(0, length);
  TEST_ASSERT_FALSE(readCredential(field, at, length));
  const uint8_t truncated[] = {4,'a','b',0};
  at = truncated;
  length = sizeof truncated;
  TEST_ASSERT_FALSE(readCredential(field, at, length));
}

static void test_led_patterns_prioritize_setup_and_joining() {
  TEST_ASSERT_TRUE(statusLight(NetworkState::setup, false, 300));
  TEST_ASSERT_FALSE(statusLight(NetworkState::setup, false, 500));
  TEST_ASSERT_TRUE(statusLight(NetworkState::connecting, false, 374));
  TEST_ASSERT_FALSE(statusLight(NetworkState::connecting, false, 375));
  TEST_ASSERT_TRUE(statusLight(NetworkState::online, false, 200));
  TEST_ASSERT_FALSE(statusLight(NetworkState::online, true, 200));
  TEST_ASSERT_TRUE(statusLight(NetworkState::online, true, 2074));
  TEST_ASSERT_FALSE(statusLight(NetworkState::online, true, 2075));
}

static void test_shared_next_input_never_resets_wifi() {
  for (bool heldAtBoot : {false, true}) {
    SetupHold hold(heldAtBoot, false);
    TEST_ASSERT_FALSE(hold.update(0, true));
    TEST_ASSERT_FALSE(hold.update(20000, true));
    TEST_ASSERT_FALSE(hold.update(20001, false));
    TEST_ASSERT_FALSE(hold.update(20002, true));
    TEST_ASSERT_FALSE(hold.update(40002, true));
  }
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_retry_timing);
  RUN_TEST(test_hotspot_stays_closed_beside_a_saved_network);
  RUN_TEST(test_hotspot_opened_by_hand_closes_when_unused);
  RUN_TEST(test_led_patterns_prioritize_setup_and_joining);
  RUN_TEST(test_startup_hold_requires_release_before_factory_reset);
  RUN_TEST(test_shared_next_input_never_resets_wifi);
  RUN_TEST(test_uk_time_at_both_dst_boundaries);
  RUN_TEST(test_serial_discriminates_console_and_improv);
  RUN_TEST(test_credential_length_prefix_is_bounded);
  return UNITY_END();
}
