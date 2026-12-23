// The gate in front of the USB console, against a model of the driver (HWCDC::write in Arduino-ESP32 3.3.12):
// a 256-byte buffer, filled in pieces of up to 256 bytes that go in whole or not at all. When a connected PC takes
// nothing, the write waits 200 ms, keeps the pieces that fitted and returns their size. The model says nothing about
// the real driver's timing or wakeups: those need a board.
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
    const size_t sent = write(size);
    taken += sent;
    gate.wrote(sent >= size, room, now);
  }

  size_t write(size_t size) {
    if (!connected || reading) return size;
    size_t sent = 0;
    while (sent < size) {
      const int piece = static_cast<int>(size - sent < BUFFER ? size - sent : BUFFER);
      if (piece > room) {
        now += 200;
        waited += 200;
        break;
      }
      room -= piece;
      sent += piece;
    }
    return sent;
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

static void test_a_message_longer_than_the_buffer_is_cut_and_not_tried_again() {
  Port port;
  port.reading = false;
  port.print(700);                                 // the first 256 bytes fit, the rest times out
  TEST_ASSERT_EQUAL_UINT32(256, port.taken);
  TEST_ASSERT_EQUAL_UINT32(200, port.waited);
  TEST_ASSERT_EQUAL_INT(0, port.room);
  for (int i = 0; i < 100; ++i) port.print(i % 2 ? 1 : 700);   // straight after it, with the buffer full
  TEST_ASSERT_EQUAL_UINT32(256, port.taken);
  TEST_ASSERT_EQUAL_UINT32(200, port.waited);
}

static void test_a_buffer_with_some_room_costs_only_a_few_waits() {
  Port port;
  port.reading = false;
  port.print(200);
  for (int i = 0; i < 500; ++i) port.print(i % 2 ? 20 : 300);  // short ones fit until the last 56 bytes are gone
  TEST_ASSERT_EQUAL_UINT32(240, port.taken);
  TEST_ASSERT_TRUE(port.waited <= 600);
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
  RUN_TEST(test_a_message_longer_than_the_buffer_is_cut_and_not_tried_again);
  RUN_TEST(test_a_buffer_with_some_room_costs_only_a_few_waits);
  RUN_TEST(test_output_returns_as_soon_as_the_pc_reads);
  RUN_TEST(test_an_unplugged_port_is_never_held_back);
  RUN_TEST(test_a_stalled_port_is_tried_again_now_and_then);
  return UNITY_END();
}
