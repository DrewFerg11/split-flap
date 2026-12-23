// The gate in front of the USB console, against a model of the driver: a 256-byte buffer, and a write that waits
// 200 ms in total when a connected PC takes nothing.
#include <unity.h>
#include "write_gate.h"

using sfctl::WriteGate;

namespace {

struct Port {
  static constexpr int BUFFER = 256;
  bool connected = true, reading = true;
  int room = BUFFER;
  uint32_t now = 0, waited = 0;
  size_t taken = 0;
  WriteGate gate;

  void print(size_t size) {
    now += 5;
    if (reading) room = BUFFER;
    if (gate.isStalled() && !gate.open(size, connected, room, now)) return;
    const bool whole = !connected || reading || size <= static_cast<size_t>(room);
    if (whole) {
      taken += size;
      if (connected && !reading) room -= static_cast<int>(size);
    } else {
      now += 200;
      waited += 200;
    }
    gate.wrote(whole, room, now);
  }
};

}  // namespace

void setUp() {}
void tearDown() {}

static void test_a_reading_pc_gets_everything() {
  Port port;
  for (int i = 0; i < 100; ++i) port.print(700);
  TEST_ASSERT_EQUAL_UINT32(70000, port.taken);
  TEST_ASSERT_EQUAL_UINT32(0, port.waited);
}

static void test_a_pc_that_reads_nothing_holds_up_the_console_once() {
  Port port;
  port.reading = false;
  for (int i = 0; i < 1000; ++i) port.print(60);   // 5 s of lines
  TEST_ASSERT_EQUAL_UINT32(200, port.waited);
  TEST_ASSERT_TRUE(port.gate.isStalled());
}

static void test_output_returns_as_soon_as_the_pc_reads() {
  Port port;
  port.reading = false;
  for (int i = 0; i < 10; ++i) port.print(60);
  port.reading = true;
  const size_t before = port.taken;
  port.print(700);                                 // longer than the buffer: it still goes out
  TEST_ASSERT_EQUAL_UINT32(before + 700, port.taken);
  TEST_ASSERT_FALSE(port.gate.isStalled());
}

static void test_an_unplugged_port_is_never_held_back() {
  Port port;
  port.reading = false;
  for (int i = 0; i < 10; ++i) port.print(60);
  port.connected = false;                          // the driver then keeps the newest output without waiting
  const uint32_t waited = port.waited;
  const size_t before = port.taken;
  port.print(60);
  TEST_ASSERT_EQUAL_UINT32(before + 60, port.taken);
  TEST_ASSERT_EQUAL_UINT32(waited, port.waited);
}

static void test_a_stalled_port_is_tried_again_now_and_then() {
  WriteGate gate;
  gate.wrote(false, 0, 1000);
  TEST_ASSERT_FALSE(gate.open(10, true, 0, 1000 + WriteGate::RETRY_MS - 1));
  TEST_ASSERT_TRUE(gate.open(10, true, 0, 1000 + WriteGate::RETRY_MS));
  gate.wrote(false, 0, UINT32_MAX - 5);            // across the millis() wrap
  TEST_ASSERT_FALSE(gate.open(10, true, 0, 5));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_a_reading_pc_gets_everything);
  RUN_TEST(test_a_pc_that_reads_nothing_holds_up_the_console_once);
  RUN_TEST(test_output_returns_as_soon_as_the_pc_reads);
  RUN_TEST(test_an_unplugged_port_is_never_held_back);
  RUN_TEST(test_a_stalled_port_is_tried_again_now_and_then);
  return UNITY_END();
}
