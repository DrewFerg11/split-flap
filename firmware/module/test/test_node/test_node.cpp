// Module logic (src/node.cpp) on the PC, against the hardware fake (test/support/hw_fake.h): addressing over the
// ENUM chain, replies and their timing, status, settings, homing, moves, stall and over-current protection.
//
// node.cpp is compiled unchanged: it reaches the chip only through include/hw.h and src/usart.h, and the fake
// stands in for both. Time is virtual and moves when the firmware blocks or the test advances it.
#include <string.h>
#include <unity.h>
#include "../support/hw_fake.h"
#include "../../src/node.cpp"

using fake::w;

// node.cpp keeps its state in file-scope statics; the real chip starts from reset values once, a test run starts
// every case from them again. (loop() also has function-local statics for its ADC and hall-noise timers; the fake's
// clock keeps running across cases, so those stay consistent.)
static void resetNodeState() {
  myAddr = ADDR_NEW;
  placedMs = 0;
  mode = M_IDLE;
  stopReason = R_NONE;
  fresh = true;
  homed = false;
  hallZero = 0;
  target = 0;
  targetFlap = 255;
  brakeLead = 0;
  dutyPct = 0;
  lastErr = aux = 0;
  moveStartMs = lastMoveMs = 0;
  moveLimitMs = 0;
  moveStartCount = lastSeenCount = 0;
  settleUntil = 0;
  settleKind = S_STOP;
  identUntil = rxFlashUntil = 0;
  identBlink = rxFlash = false;
  milliamps = peakmA = overSince = 0;
  testStage = 0;
  testT0 = 0;
  testC0 = testC1 = 0;
  hallHit = false;
  hallRaw = 0;
  hallEdges = 0;
  parser = Parser();
}

void setUp() {
  fake::reset();
  resetNodeState();
  setup();
}
void tearDown() {}

// ---------------------------------------------------------------------------------------------- helpers ---

static void send(uint8_t addr, uint8_t cmd, const void *payload = nullptr, uint8_t size = 0) {
  uint8_t buf[MAX_FRAME];
  size_t n = encode(buf, addr, cmd, payload, size);
  for (size_t i = 0; i < n; i++) w.rx.push_back(buf[i]);
}

// Run loop() passes, 100 us apart, for the given virtual milliseconds.
static void run(uint32_t ms) {
  uint64_t end = w.nowUs + (uint64_t)ms * 1000;
  while (w.nowUs < end) {
    loop();
    fake::advanceUs(100);
  }
}

// Run until the module reports it is idle again (or give up after maxMs).
static void runUntilIdle(uint32_t maxMs) {
  uint64_t end = w.nowUs + (uint64_t)maxMs * 1000;
  while (w.nowUs < end) {
    loop();
    fake::advanceUs(100);
    if (mode == M_IDLE) return;
  }
}

static Frame frameOf(const fake::TxFrame &tx) {
  Parser p;
  for (size_t i = 0; i < tx.bytes.size(); i++) {
    if (p.feed(tx.bytes[i], (uint32_t)(tx.startUs / 1000))) return p.frame();
  }
  TEST_FAIL_MESSAGE("transmitted bytes are not a valid frame");
  return Frame{};
}

static Frame onlyReply() {
  TEST_ASSERT_EQUAL_UINT32(1, w.tx.size());
  return frameOf(w.tx[0]);
}

// Place the module at an address the way the host does: ENUM_IN high, discover, assign.
static void place(uint8_t address) {
  w.enumInPin = true;
  uint8_t seed = 0;
  send(ADDR_NEW, C_DISCOVER, &seed, 1);
  run(20);
  AssignMsg m = {};
  memcpy(m.uid, w.uid, sizeof m.uid);
  m.addr = address;
  send(ADDR_NEW, C_ASSIGN, &m, sizeof m);
  run(5);
  w.tx.clear();
}

static Status statusOf(uint8_t address) {
  w.tx.clear();
  send(address, C_STATUS);
  run(5);
  Frame f = onlyReply();
  TEST_ASSERT_EQUAL_UINT8(address, f.addr);
  TEST_ASSERT_EQUAL_UINT8(C_STATUS | REPLY, f.cmd);
  TEST_ASSERT_EQUAL_UINT8(sizeof(Status), f.len);
  Status s;
  memcpy(&s, f.data, sizeof s);
  w.tx.clear();
  return s;
}

static void set(uint8_t address, uint8_t key, int32_t value) {
  SetMsg m = {key, value};
  send(address, C_SET, &m, sizeof m);
  run(5);
  w.tx.clear();
}

// ------------------------------------------------------------------------------------------------ boot ---

void test_boot_leaves_the_motor_coasting_and_enum_out_low() {
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[2]);
  TEST_ASSERT_FALSE(w.enumOutPin);
  TEST_ASSERT_NOT_NULL(w.hallIsr);
}

void test_unplaced_module_blinks_at_2hz() {
  int toggles = 0;
  bool last = w.led;
  uint64_t end = w.nowUs + 1000000;
  while (w.nowUs < end) {
    loop();
    fake::advanceUs(100);
    if (w.led != last) { toggles++; last = w.led; }
  }
  TEST_ASSERT_INT_WITHIN(1, 4, toggles);   // 2 Hz: on 250 ms, off 250 ms
}

void test_unplaced_module_answers_only_enumeration() {
  send(1, C_PING);
  send(ADDR_BCAST, C_STATUS);
  run(10);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());
}

// ------------------------------------------------------------------------------------------- enumeration ---

void test_discover_needs_enum_in_and_replies_in_its_slot() {
  uint8_t seed = 7;
  send(ADDR_NEW, C_DISCOVER, &seed, 1);
  run(30);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());          // ENUM_IN low: not eligible

  w.enumInPin = true;
  uint64_t t0 = w.nowUs;
  send(ADDR_NEW, C_DISCOVER, &seed, 1);
  run(30);
  Frame f = onlyReply();
  TEST_ASSERT_EQUAL_UINT8(ADDR_NEW, f.addr);
  TEST_ASSERT_EQUAL_UINT8(C_DISCOVER | REPLY, f.cmd);
  TEST_ASSERT_EQUAL_UINT8(sizeof(Ping), f.len);
  Ping ping;
  memcpy(&ping, f.data, sizeof ping);
  TEST_ASSERT_EQUAL_UINT8(FW_VERSION, ping.fw);
  TEST_ASSERT_EQUAL_UINT32_ARRAY(w.uid, ping.uid, 3);
  TEST_ASSERT_EQUAL_UINT16(w.devid, ping.chip);
  // The module waits its slot, then the 500 us the host needs to turn its transceiver round.
  uint32_t slot = discoverSlot(w.uid, seed);
  TEST_ASSERT_EQUAL_UINT64(t0 + (uint64_t)slot * SLOT_US + 500, w.tx[0].startUs);
}

void test_assign_takes_the_address_and_enum_out_waits_for_advance() {
  w.enumInPin = true;
  AssignMsg other = {};
  other.uid[0] = 1;
  other.addr = 9;
  send(ADDR_NEW, C_ASSIGN, &other, sizeof other);    // someone else's UID
  run(5);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());

  AssignMsg mine = {};
  memcpy(mine.uid, w.uid, sizeof mine.uid);
  mine.addr = 5;
  uint64_t t0 = w.nowUs;
  send(ADDR_NEW, C_ASSIGN, &mine, sizeof mine);
  run(5);
  Frame f = onlyReply();
  TEST_ASSERT_EQUAL_UINT8(5, f.addr);
  TEST_ASSERT_EQUAL_UINT8(C_ASSIGN | REPLY, f.cmd);
  TEST_ASSERT_EQUAL_UINT64(t0 + 500, w.tx[0].startUs);
  TEST_ASSERT_FALSE(w.enumOutPin);                   // not until the host advances

  send(ADDR_BCAST, C_ADVANCE);
  run(2);
  TEST_ASSERT_TRUE(w.enumOutPin);

  send(ADDR_BCAST, C_UNASSIGN);
  run(2);
  TEST_ASSERT_FALSE(w.enumOutPin);
  w.tx.clear();
  send(5, C_PING);
  run(5);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());          // back to unplaced
}

void test_assign_outside_the_address_range_is_refused() {
  w.enumInPin = true;
  AssignMsg m = {};
  memcpy(m.uid, w.uid, sizeof m.uid);
  m.addr = 0;
  send(ADDR_NEW, C_ASSIGN, &m, sizeof m);
  run(5);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());
}

// ------------------------------------------------------------------------------------------------ replies ---

void test_placed_module_answers_ping_after_the_reply_delay() {
  place(3);
  uint64_t t0 = w.nowUs;
  send(3, C_PING);
  run(5);
  Frame f = onlyReply();
  TEST_ASSERT_EQUAL_UINT8(3, f.addr);
  TEST_ASSERT_EQUAL_UINT8(C_PING | REPLY, f.cmd);
  TEST_ASSERT_EQUAL_UINT64(t0 + 500, w.tx[0].startUs);
}

void test_frames_for_other_addresses_and_broadcasts_get_no_reply() {
  place(3);
  send(4, C_PING);
  send(ADDR_BCAST, C_STATUS);
  run(10);
  TEST_ASSERT_EQUAL_UINT32(0, w.tx.size());
}

void test_status_reports_pins_count_and_defaults() {
  place(3);
  w.encoder = 123;
  w.hallLow = true;
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(FW_VERSION, s.fw);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, s.mode);
  TEST_ASSERT_BITS_HIGH(F_FRESH | F_HALL | F_ENUM, s.flags);
  TEST_ASSERT_BITS_LOW(F_HOMED, s.flags);
  TEST_ASSERT_EQUAL_INT32(123, s.count);
  TEST_ASSERT_EQUAL_INT16(-1, s.flapX100);
  TEST_ASSERT_EQUAL_UINT8(255, s.target);
}

void test_set_clears_fresh_and_dir_flips_the_count_sign() {
  place(3);
  w.encoder = 100;
  set(3, K_DIR, 1);
  Status s = statusOf(3);
  TEST_ASSERT_BITS_LOW(F_FRESH, s.flags);
  TEST_ASSERT_EQUAL_INT32(-100, s.count);
}

void test_get_returns_the_settings_table() {
  place(3);
  send(3, C_GET);
  run(5);
  Frame f = onlyReply();
  TEST_ASSERT_EQUAL_UINT8(sizeof(int32_t) * K_COUNT, f.len);
  int32_t values[K_COUNT];
  memcpy(values, f.data, sizeof values);
  TEST_ASSERT_EQUAL_INT32_ARRAY(KEY_DEFAULTS, values, K_COUNT);
}

void test_zero_resets_the_encoder_and_forgets_home() {
  place(3);
  w.encoder = 500;
  send(3, C_ZERO);
  run(5);
  TEST_ASSERT_EQUAL_INT32(0, w.encoder);
  w.tx.clear();
}

// ---------------------------------------------------------------------------------------------- motion ---

void test_homing_stops_at_the_hall_edge_and_coasts() {
  place(3);
  set(3, K_REST, -1);                                 // homing alone, without the move on to the rest flap
  w.hallEdgeAt = 600;
  w.countsPerSecondAtFull = 20000;
  send(3, C_HOME);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_HOMING, mode);
  w.tx.clear();
  runUntilIdle(5000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, s.mode);
  TEST_ASSERT_EQUAL_UINT8(R_HOMED, s.stop);
  TEST_ASSERT_BITS_HIGH(F_HOMED, s.flags);
  TEST_ASSERT_GREATER_OR_EQUAL_INT32(600, s.count);  // the edge was passed, not missed
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);             // coasting again
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[2]);
}

void test_homing_without_a_hall_edge_gives_up() {
  place(3);
  w.countsPerSecondAtFull = 80000;
  send(3, C_HOME);
  run(5);
  w.tx.clear();
  runUntilIdle(20000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_NOHALL, s.stop);
  TEST_ASSERT_BITS_LOW(F_HOMED, s.flags);
}

void test_homing_ends_on_the_blank_by_default() {
  place(3);                                           // default rest 0: the module moves on to flap 0, the blank
  w.hallEdgeAt = 600;
  w.countsPerSecondAtFull = 20000;
  send(3, C_HOME);
  run(5);
  w.tx.clear();
  runUntilIdle(20000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, s.mode);
  TEST_ASSERT_EQUAL_UINT8(R_DONE, s.stop);
  TEST_ASSERT_BITS_HIGH(F_HOMED, s.flags);
  TEST_ASSERT_INT32_WITHIN(150, 600 + KEY_DEFAULTS[K_FOFF], s.count);  // flap 0 is foff counts past the hall edge
}

void test_flap_command_needs_a_home_first() {
  place(3);
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  w.tx.clear();
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_NOTHOMED, s.stop);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, s.mode);
}

void test_flap_move_after_homing_finishes() {
  place(3);
  w.hallEdgeAt = 600;
  w.countsPerSecondAtFull = 20000;
  send(3, C_HOME);
  run(5);
  runUntilIdle(5000);
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  w.tx.clear();
  runUntilIdle(20000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, s.mode);
  TEST_ASSERT_EQUAL_UINT8(R_DONE, s.stop);
  TEST_ASSERT_EQUAL_UINT8(10, s.target);
}

void test_moves_only_go_forward() {
  place(3);
  int32_t back = -100;
  send(3, C_MOVE, &back, sizeof back);
  run(5);
  w.tx.clear();
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
}

// A drum that has learned a brake lead of 60 counts, nudged by 20 at a time.
void test_a_nudge_shorter_than_the_brake_lead_still_moves() {
  place(3);
  set(3, K_LEAD, 60);
  w.countsPerSecondAtFull = 4000;
  for (int i = 0; i < 5; i++) {
    const int32_t from = w.encoder, by = 20;
    send(3, C_MOVE, &by, sizeof by);
    run(5);
    runUntilIdle(5000);
    TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
    TEST_ASSERT_EQUAL_UINT8(R_DONE, stopReason);
    TEST_ASSERT_TRUE(w.encoder - from >= 10);
    TEST_ASSERT_TRUE(w.encoder - from <= 40);
  }
}

void test_moves_by_a_count_leave_the_brake_lead_alone() {
  place(3);
  w.countsPerSecondAtFull = 4000;
  set(3, K_LEAD, 60);
  for (int32_t by : {5, 20, 150, 3000}) {
    send(3, C_MOVE, &by, sizeof by);
    run(5);
    runUntilIdle(20000);
    TEST_ASSERT_EQUAL_UINT8(R_DONE, stopReason);
    TEST_ASSERT_EQUAL_INT32(60, cfg[K_LEAD]);
  }
}

void test_a_flap_move_still_teaches_the_brake_lead() {
  place(3);
  w.countsPerSecondAtFull = 4000;
  set(3, K_LEAD, 60);
  homed = true;
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  runUntilIdle(20000);
  TEST_ASSERT_EQUAL_UINT8(R_DONE, stopReason);
  TEST_ASSERT_TRUE(cfg[K_LEAD] < 60);                // the fake drum hardly coasts, so it stopped short
}

void test_a_jammed_drum_trips_the_stall_guard() {
  place(3);
  w.motorFree = false;
  int8_t pct = 50;
  send(3, C_DRIVE, &pct, 1);
  run(5);
  w.tx.clear();
  runUntilIdle(5000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_STALL, s.stop);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[2]);
}

void test_sustained_over_current_stops_the_motor() {
  place(3);
  set(3, K_ILIM, 500);
  w.adc = 2048;                                      // about 5 A at the sense resistor
  w.countsPerSecondAtFull = 20000;
  int8_t pct = 30;
  send(3, C_DRIVE, &pct, 1);
  run(5);
  w.tx.clear();
  runUntilIdle(3000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_OVERCURRENT, s.stop);
}

void test_drive_stops_by_itself_after_the_time_limit() {
  place(3);
  w.countsPerSecondAtFull = 20000;
  int8_t pct = 30;
  send(3, C_DRIVE, &pct, 1);
  run(5);
  w.tx.clear();
  runUntilIdle(15000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_TIMEOUT, s.stop);
}

void test_stop_command_brakes_then_coasts() {
  place(3);
  w.countsPerSecondAtFull = 20000;
  int8_t pct = 30;
  send(3, C_DRIVE, &pct, 1);
  run(50);
  TEST_ASSERT_EQUAL_UINT8(M_DRIVE, mode);
  send(3, C_STOP);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_SETTLE, mode);
  w.tx.clear();
  runUntilIdle(1000);
  Status s = statusOf(3);
  TEST_ASSERT_EQUAL_UINT8(R_USER, s.stop);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);
}

void test_identify_blinks_the_led_fast() {
  place(3);
  send(3, C_IDENT);
  run(5);
  int toggles = 0;
  bool last = w.led;
  uint64_t end = w.nowUs + 500000;
  while (w.nowUs < end) {
    loop();
    fake::advanceUs(100);
    if (w.led != last) { toggles++; last = w.led; }
  }
  // 5 Hz (100 ms on, 100 ms off) gives 5 edges in 500 ms; the unplaced 2 Hz blink would give 2.
  TEST_ASSERT_GREATER_OR_EQUAL_INT(4, toggles);
  w.tx.clear();
}

void test_identify_turns_the_drum_once_and_stops() {
  place(3);
  const int32_t start = w.encoder;
  send(3, C_IDENT);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_IDENT, mode);
  runUntilIdle(30000);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
  const int32_t turned = w.encoder - start;   // one revolution, within the brake lead and a little coasting
  TEST_ASSERT_INT_WITHIN(150, cfg[K_CPR], turned);
  w.tx.clear();
}

void test_identify_turns_keep_a_homed_module_on_its_flap() {
  place(3);
  w.hallEdgeAt = 600;
  w.countsPerSecondAtFull = 20000;
  send(3, C_HOME);
  run(5);
  runUntilIdle(20000);                                // homed, resting on flap 0
  const uint8_t flap = 7;
  send(3, C_FLAP, &flap, 1);
  run(5);
  runUntilIdle(20000);
  const int32_t shown = motion::countAdd(hallZero, cfg[K_FOFF] + lroundf(7 * motion::countsPerFlap(cfg[K_CPR], cfg[K_FLAPS])));
  for (int turn = 0; turn < 3; ++turn) {             // each turn aims at flap 7's own position: no drift
    send(3, C_IDENT);
    run(5);
    TEST_ASSERT_EQUAL_UINT8(M_IDENT, mode);
    runUntilIdle(30000);
    TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
    TEST_ASSERT_EQUAL_INT(7, (int)lroundf(currentFlap()) % cfg[K_FLAPS]);
    const int32_t off = motion::countDiff(w.encoder, shown) % cfg[K_CPR];
    TEST_ASSERT_INT_WITHIN(60, 0, off > cfg[K_CPR] / 2 ? off - cfg[K_CPR] : off < -cfg[K_CPR] / 2 ? off + cfg[K_CPR] : off);
  }
  w.tx.clear();
}

void test_identify_stops_on_time_when_the_count_runs_backwards() {
  place(3);
  set(3, K_STALL, 60000);                     // the stall guard at its slowest, so the time limit is what ends it
  w.countsPerSecondAtFull = -4000;            // swapped encoder phases: driving forward counts down
  send(3, C_IDENT);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_IDENT, mode);
  runUntilIdle(30000);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
  TEST_ASSERT_EQUAL_UINT8(R_TIMEOUT, stopReason);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[2]);
  w.countsPerSecondAtFull = 4000;
  w.tx.clear();
}

// ------------------------------------------------------------------- limits on a move that isn't working ---

// Motor off and coasting, whatever stopped it.
static void assertMotorOff() {
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[1]);
  TEST_ASSERT_EQUAL_UINT32(0, w.pwm[2]);
}

// Swapped encoder phases: the drum turns forward and the count runs down. A count going the wrong way is not
// headway, so every forward motion stops within the stall time instead of running on.
void test_backwards_counts_stop_a_home_a_move_and_an_identify_turn() {
  place(3);
  w.countsPerSecondAtFull = -4000;
  w.hallEdgeAt = -600;                        // the magnet is there to be found: it must not get that far
  send(3, C_HOME);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_HOMING, mode);
  runUntilIdle(2000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_STALL, stopReason);
  TEST_ASSERT_FALSE(homed);

  homed = true;                               // as if it had homed before the fault
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  runUntilIdle(2000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_STALL, stopReason);

  send(3, C_IDENT);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_IDENT, mode);
  runUntilIdle(2000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_STALL, stopReason);
  w.countsPerSecondAtFull = 4000;
  w.tx.clear();
}

// A jammed drum whose encoder sits on an edge: one bit toggles, the count goes 0, 1, 0, 1. That used to pass for
// motion and keep the motor driving a stalled drum for good.
void test_a_dithering_encoder_on_a_jammed_drum_trips_the_stall_guard() {
  place(3);
  homed = true;
  w.motorFree = false;
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  for (int i = 0; i < 30 && mode != M_IDLE; i++) {   // up to 3 s, a toggle every 100 ms
    w.encoder = i & 1;
    run(100);
  }
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_STALL, stopReason);
  w.tx.clear();
}

// The stall setting tunes the guard; no value switches it off. Zero and negative values used to: a negative one
// became a wait of weeks.
void test_no_stall_setting_switches_the_guard_off() {
  for (int32_t value : {-1, 0, INT32_MIN}) {
    setUp();
    place(3);
    set(3, K_STALL, value);
    homed = true;
    w.motorFree = false;
    uint8_t flap = 10;
    send(3, C_FLAP, &flap, 1);
    run(5);
    runUntilIdle(1000);                       // the 400 ms start-up allowance, then the shortest stall time
    assertMotorOff();
    TEST_ASSERT_EQUAL_UINT8(R_STALL, stopReason);
  }
  setUp();                                    // the largest value is held to 60 s; the move's own time limit is sooner
  place(3);
  set(3, K_STALL, INT32_MAX);
  homed = true;
  w.motorFree = false;
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(5);
  runUntilIdle(65000);
  assertMotorOff();
  TEST_ASSERT_TRUE(stopReason == R_STALL || stopReason == R_TIMEOUT);
  w.tx.clear();
}

// A drum that turns far slower than any real one, but steadily enough that the stall guard stays quiet: the move
// is given up once the time its distance allows has passed.
void test_a_move_that_takes_too_long_for_its_distance_times_out() {
  place(3);
  homed = true;
  w.countsPerSecondAtFull = 100;              // 40 counts a second at the fast duty; a real drum does thousands
  uint8_t flap = 10;                          // most of a revolution away: flap 0 is 39 flaps past the hall edge
  send(3, C_FLAP, &flap, 1);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  const uint32_t limit = moveLimitMs;
  const int32_t distance = motion::countDiff(target, 0);
  TEST_ASSERT_TRUE(distance > 0 && distance <= cfg[K_CPR] + cfg[K_LEAD]);
  TEST_ASSERT_EQUAL_UINT32(2000 + (uint64_t)distance * 20000 / cfg[K_CPR], limit);   // 20 s a revolution, plus 2 s
  runUntilIdle(limit - 500);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);      // still inside its time
  runUntilIdle(1000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_TIMEOUT, stopReason);
  w.countsPerSecondAtFull = 4000;
  w.tx.clear();
}

void test_a_long_move_gets_time_for_its_distance() {
  place(3);
  w.countsPerSecondAtFull = 8000;             // 3200 counts a second at the fast duty
  int16_t revs = 3;                           // a calibration-style move: about 10 s at this speed
  send(3, C_REV, &revs, sizeof revs);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  TEST_ASSERT_EQUAL_UINT32(3 * 20000 + 2000, moveLimitMs);
  runUntilIdle(30000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_DONE, stopReason);
  TEST_ASSERT_INT32_WITHIN(100, 3 * cfg[K_CPR], w.encoder);
  w.countsPerSecondAtFull = 4000;
  w.tx.clear();
}

// Homing gives up by count after two revolutions. If the count crawls, the time for two revolutions ends it.
void test_homing_times_out_when_the_count_crawls() {
  place(3);
  w.countsPerSecondAtFull = 400;              // 100 counts a second at the home duty: two revolutions would take 217 s
  send(3, C_HOME);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_HOMING, mode);
  runUntilIdle(41000);
  TEST_ASSERT_EQUAL_UINT8(M_HOMING, mode);
  runUntilIdle(2000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_TIMEOUT, stopReason);
  TEST_ASSERT_FALSE(homed);
  w.countsPerSecondAtFull = 4000;
  w.tx.clear();
}

// C_ZERO moves the count's origin: a move aimed at a count on the old scale stops instead of chasing it.
void test_zero_during_a_move_stops_it() {
  place(3);
  w.encoder = 500000;
  homed = true;
  uint8_t flap = 10;
  send(3, C_FLAP, &flap, 1);
  run(50);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  send(3, C_ZERO);
  runUntilIdle(1000);
  assertMotorOff();
  TEST_ASSERT_EQUAL_UINT8(R_USER, stopReason);
  TEST_ASSERT_FALSE(homed);
  TEST_ASSERT_INT32_WITHIN(400, 0, w.encoder);   // zeroed, plus what it coasted
  w.tx.clear();
}

// Distances near the end of the 32-bit count can't be compared exactly, so they are refused, not attempted.
void test_absurd_distances_are_refused() {
  place(3);
  set(3, K_CPR, 200000);                      // the calibration's temporary value
  int16_t revs = 32767;                       // 6.5e9 counts: more than an int32 holds
  send(3, C_REV, &revs, sizeof revs);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
  int32_t counts = INT32_MAX;
  send(3, C_MOVE, &counts, sizeof counts);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_IDLE, mode);
  revs = 32;                                  // the most a calibration asks for is still accepted
  send(3, C_REV, &revs, sizeof revs);
  run(5);
  TEST_ASSERT_EQUAL_UINT8(M_MOVE, mode);
  w.tx.clear();
}

// The identify blink and the traffic flash end on time when millis() wraps while they run (every 49.7 days).
void test_led_timers_end_across_the_millis_wrap() {
  w.nowUs = (uint64_t)(UINT32_MAX - 1000) * 1000;   // one second before the wrap
  place(3);
  run(600u * 3 + 600);                        // past the address blinks and past the wrap
  TEST_ASSERT_TRUE(millis() < 5000);
  w.nowUs = (uint64_t)UINT32_MAX * 1000 + (uint64_t)(UINT32_MAX - 1000) * 1000;   // and before the next one
  set(3, K_REST, -1);                         // any frame: starts the 40 ms traffic flash
  send(3, C_IDENT);
  run(5);
  auto toggles = [](uint32_t ms) {
    int count = 0;
    bool last = w.led;
    uint64_t end = w.nowUs + (uint64_t)ms * 1000;
    while (w.nowUs < end) {
      loop();
      fake::advanceUs(100);
      if (w.led != last) { count++; last = w.led; }
    }
    return count;
  };
  TEST_ASSERT_GREATER_OR_EQUAL_INT(4, toggles(500));   // blinking at 5 Hz before the wrap
  run(800);                                   // across the wrap
  TEST_ASSERT_GREATER_OR_EQUAL_INT(4, toggles(500));   // and still blinking after it
  run(1500);                                  // 3 s after the command
  TEST_ASSERT_FALSE(identBlink);
  runUntilIdle(30000);                        // the identify turn ends
  run(2000);
  TEST_ASSERT_FALSE(rxFlash);
  TEST_ASSERT_LESS_OR_EQUAL_INT(2, toggles(900));   // the 1 Hz heartbeat, not the 5 Hz blink
  w.tx.clear();
}

int main(int, char **) {
  UNITY_BEGIN();
  RUN_TEST(test_boot_leaves_the_motor_coasting_and_enum_out_low);
  RUN_TEST(test_unplaced_module_blinks_at_2hz);
  RUN_TEST(test_unplaced_module_answers_only_enumeration);
  RUN_TEST(test_discover_needs_enum_in_and_replies_in_its_slot);
  RUN_TEST(test_assign_takes_the_address_and_enum_out_waits_for_advance);
  RUN_TEST(test_assign_outside_the_address_range_is_refused);
  RUN_TEST(test_placed_module_answers_ping_after_the_reply_delay);
  RUN_TEST(test_frames_for_other_addresses_and_broadcasts_get_no_reply);
  RUN_TEST(test_status_reports_pins_count_and_defaults);
  RUN_TEST(test_set_clears_fresh_and_dir_flips_the_count_sign);
  RUN_TEST(test_get_returns_the_settings_table);
  RUN_TEST(test_zero_resets_the_encoder_and_forgets_home);
  RUN_TEST(test_homing_stops_at_the_hall_edge_and_coasts);
  RUN_TEST(test_homing_without_a_hall_edge_gives_up);
  RUN_TEST(test_flap_command_needs_a_home_first);
  RUN_TEST(test_flap_move_after_homing_finishes);
  RUN_TEST(test_moves_only_go_forward);
  RUN_TEST(test_a_nudge_shorter_than_the_brake_lead_still_moves);
  RUN_TEST(test_moves_by_a_count_leave_the_brake_lead_alone);
  RUN_TEST(test_a_flap_move_still_teaches_the_brake_lead);
  RUN_TEST(test_a_jammed_drum_trips_the_stall_guard);
  RUN_TEST(test_sustained_over_current_stops_the_motor);
  RUN_TEST(test_drive_stops_by_itself_after_the_time_limit);
  RUN_TEST(test_stop_command_brakes_then_coasts);
  RUN_TEST(test_identify_blinks_the_led_fast);
  RUN_TEST(test_identify_turns_the_drum_once_and_stops);
  RUN_TEST(test_identify_turns_keep_a_homed_module_on_its_flap);
  RUN_TEST(test_identify_stops_on_time_when_the_count_runs_backwards);
  RUN_TEST(test_backwards_counts_stop_a_home_a_move_and_an_identify_turn);
  RUN_TEST(test_a_dithering_encoder_on_a_jammed_drum_trips_the_stall_guard);
  RUN_TEST(test_no_stall_setting_switches_the_guard_off);
  RUN_TEST(test_a_move_that_takes_too_long_for_its_distance_times_out);
  RUN_TEST(test_a_long_move_gets_time_for_its_distance);
  RUN_TEST(test_homing_times_out_when_the_count_crawls);
  RUN_TEST(test_zero_during_a_move_stops_it);
  RUN_TEST(test_absurd_distances_are_refused);
  RUN_TEST(test_led_timers_end_across_the_millis_wrap);
  RUN_TEST(test_homing_ends_on_the_blank_by_default);   // last: its long move leaves the hall-noise timer running
  return UNITY_END();
}
