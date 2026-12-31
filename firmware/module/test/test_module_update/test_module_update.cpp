#include <unity.h>
#include "module_update.h"
#include "module_update_dispatch.h"
#include "module_boot_image.h"
#include "sfbus.h"

using namespace sfbus::update;

void setUp() {}
void tearDown() {}

static void test_crc_and_target_checks() {
  const uint8_t reference[] = "123456789";
  const auto crc = crc32(reference, 9);
  TEST_ASSERT_EQUAL_HEX32(0xcbf43926, crc);
  TEST_ASSERT_EQUAL_HEX32(crc, crc32(reference + 4, 5, crc32(reference, 4)));
  uint8_t file[] = {
    'S', 'F', 'P', '1', 9, 0, 0, 0, 0x26, 0x39, 0xf4, 0xcb,
    1, 0, 0, 0, 7, 0, 3, 0, '1', '2', '3', '4', '5', '6', '7', '8', '9',
  };
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 7, 3, 1, false) == Validation::ok);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file - 1, 9, 7, 3, 1, false) == Validation::invalid);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 8, 7, 3, 1, false) == Validation::tooLarge);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 8, 3, 1, false) == Validation::incompatible);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 7, 4, 1, false) == Validation::incompatible);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 7, 3, 2, false) == Validation::downgrade);
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 7, 3, 2, true) == Validation::ok);
  file[sizeof file - 1] ^= 1;
  TEST_ASSERT_TRUE(validateImage(file, sizeof file, 9, 7, 3, 1, false) == Validation::badCrc);
}

static void test_begin_wire_format() {
  using namespace sfbus;
  const BeginMsg begin{0x04030201, 64, 0x08070605, 2, 0x466, 3, ALLOW_DOWNGRADE};
  const uint8_t expected[] = {1, 2, 3, 4, 64, 0, 0, 0, 5, 6, 7, 8,
                              2, 0, 0, 0, 0x66, 4, 3, 0, 1};
  uint8_t buffer[MAX_FRAME];
  auto length = encode(buffer, 3, C_UPDATE_BEGIN, &begin, sizeof begin);
  Parser parser;
  for (size_t i = 0; i + 1 < length; ++i) TEST_ASSERT_FALSE(parser.feed(buffer[i], 0));
  TEST_ASSERT_TRUE(parser.feed(buffer[length - 1], 0));
  const auto &frame = parser.frame();
  TEST_ASSERT_EQUAL_UINT8(3, frame.addr);
  TEST_ASSERT_EQUAL_UINT8(19, frame.cmd);
  TEST_ASSERT_EQUAL_UINT8(sizeof expected, frame.len);
  TEST_ASSERT_EQUAL_UINT8_ARRAY(expected, frame.data, sizeof expected);
}

static void test_missing_chunks_and_retries() {
  Chunks<4> chunks;
  TEST_ASSERT_FALSE(chunks.begin(77 * 4));
  TEST_ASSERT_TRUE(chunks.begin(3 * CHUNK_BYTES + 5));
  TEST_ASSERT_FALSE(chunks.record(1, CHUNK_BYTES));
  TEST_ASSERT_FALSE(chunks.record(3 * CHUNK_BYTES, 4));
  TEST_ASSERT_TRUE(chunks.record(3 * CHUNK_BYTES, 5));
  TEST_ASSERT_TRUE(chunks.record(CHUNK_BYTES, CHUNK_BYTES));
  TEST_ASSERT_TRUE(chunks.record(CHUNK_BYTES, CHUNK_BYTES));
  TEST_ASSERT_EQUAL(0, chunks.missing().offset);
  TEST_ASSERT_EQUAL(CHUNK_BYTES, chunks.missing().size);
  TEST_ASSERT_TRUE(chunks.record(0, CHUNK_BYTES));
  TEST_ASSERT_EQUAL(2 * CHUNK_BYTES, chunks.missing().offset);
  TEST_ASSERT_FALSE(chunks.complete());
  TEST_ASSERT_TRUE(chunks.record(2 * CHUNK_BYTES, CHUNK_BYTES));
  TEST_ASSERT_TRUE(chunks.complete());
  TEST_ASSERT_TRUE(chunks.begin(8));
  TEST_ASSERT_FALSE(chunks.complete());
}

static void test_receiver_keeps_progress_through_retries() {
  Receiver<2> receiver;
  const BeginMsg begin{42, 68, 0, 2, 7, 3, 0};
  unsigned prepares = 0, writes = 0;
  bool writable = false;
  const auto prepare = [&](const Image &) { ++prepares; return true; };
  const auto store = [&](uint32_t, const uint8_t *, size_t) { ++writes; return writable; };
  const uint8_t bytes[CHUNK_BYTES]{};

  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 1, prepare) == Result::ok);
  TEST_ASSERT_TRUE(receiver.data({41, 0}, bytes, sizeof bytes, store) == Result::noTransfer);
  TEST_ASSERT_TRUE(receiver.data({42, 64}, bytes, 3, store) == Result::invalid);
  TEST_ASSERT_EQUAL_UINT32(0, writes);
  TEST_ASSERT_TRUE(receiver.data({42, 64}, bytes, 4, store) == Result::flashError);
  TEST_ASSERT_EQUAL_UINT32(68, receiver.query(42).size);
  writable = true;
  TEST_ASSERT_TRUE(receiver.data({42, 64}, bytes, 4, store) == Result::ok);
  BeginMsg retry = begin;
  retry.flags = 0x80;
  TEST_ASSERT_TRUE(receiver.begin(retry, 128, 7, 3, 1, prepare) == Result::ok);
  TEST_ASSERT_TRUE(receiver.data({42, 64}, bytes, 4, store) == Result::ok);
  TEST_ASSERT_EQUAL_UINT32(1, prepares);
  TEST_ASSERT_EQUAL_UINT32(2, writes);
  TEST_ASSERT_EQUAL_UINT32(64, receiver.query(42).size);
  TEST_ASSERT_TRUE(receiver.data({42, 0}, bytes, sizeof bytes, store) == Result::ok);
  TEST_ASSERT_EQUAL_UINT32(0, receiver.query(42).size);
}

static void test_receiver_preserves_only_valid_transfer_progress() {
  Receiver<2> receiver;
  BeginMsg begin{42, 68, 0, 2, 7, 3, 0};
  const auto prepare = [](const Image &) { return true; };
  const auto failPrepare = [](const Image &) { return false; };
  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 2, prepare) == Result::ok);
  begin.crc = 1;
  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 2, failPrepare) == Result::invalid);
  ++begin.transfer;
  begin.version = 1;
  begin.flags = 0x80;
  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 2, failPrepare) == Result::downgrade);
  TEST_ASSERT_TRUE(receiver.query(42).reply.result == Result::ok);
  begin.flags = ALLOW_DOWNGRADE;
  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 2, failPrepare) == Result::flashError);
  TEST_ASSERT_TRUE(receiver.query(42).reply.result == Result::noTransfer);
  TEST_ASSERT_TRUE(receiver.query(43).reply.result == Result::noTransfer);
  TEST_ASSERT_TRUE(receiver.begin(begin, 128, 7, 3, 2, prepare) == Result::ok);
  TEST_ASSERT_EQUAL_UINT32(68, receiver.query(43).size);
}

static void test_commit_verifies_flash_before_publishing() {
  Receiver<2> receiver;
  uint8_t payload[CHUNK_BYTES + 4]{};
  payload[CHUNK_BYTES + 3] = 0x63;
  uint8_t flash[sizeof payload]{};
  const BeginMsg begin{17, sizeof payload, crc32(payload, sizeof payload), 3, 7, 3, 0};
  const auto prepare = [](const Image &) { return true; };
  const auto store = [&](uint32_t offset, const uint8_t *bytes, size_t length) {
    memcpy(flash + offset, bytes, length);
    return true;
  };
  const auto read = [&](uint32_t offset, uint8_t *bytes, size_t length) {
    if (offset > sizeof flash || length > sizeof flash - offset) return false;
    memcpy(bytes, flash + offset, length);
    return true;
  };
  unsigned publications = 0;
  bool publishable = false;
  const auto publish = [&](const Image &image) {
    ++publications;
    TEST_ASSERT_EQUAL_UINT32(sizeof payload, image.size);
    TEST_ASSERT_EQUAL_UINT32(begin.crc, image.crc);
    TEST_ASSERT_EQUAL_UINT32(begin.version, image.version);
    return publishable;
  };

  TEST_ASSERT_TRUE(receiver.begin(begin, sizeof flash, 7, 3, 2, prepare) == Result::ok);
  TEST_ASSERT_TRUE(receiver.commit(18, read, publish) == Result::noTransfer);
  TEST_ASSERT_TRUE(receiver.commit(17, read, publish) == Result::missingData);
  TEST_ASSERT_TRUE(receiver.data({17, 0}, payload, CHUNK_BYTES, store) == Result::ok);
  TEST_ASSERT_TRUE(receiver.data({17, CHUNK_BYTES}, payload + CHUNK_BYTES, 4, store) == Result::ok);
  const auto failRead = [](uint32_t, uint8_t *, size_t) { return false; };
  TEST_ASSERT_TRUE(receiver.commit(17, failRead, publish) == Result::flashError);
  flash[sizeof flash - 1] ^= 1;
  TEST_ASSERT_TRUE(receiver.commit(17, read, publish) == Result::badCrc);
  TEST_ASSERT_EQUAL_UINT32(0, publications);

  flash[sizeof flash - 1] ^= 1;
  TEST_ASSERT_TRUE(receiver.commit(17, read, publish) == Result::flashError);
  publishable = true;
  TEST_ASSERT_TRUE(receiver.commit(17, read, publish) == Result::ok);
  // A retry of a successful COMMIT returns before touching flash.
  TEST_ASSERT_TRUE(receiver.commit(17, failRead, publish) == Result::ok);
  TEST_ASSERT_EQUAL_UINT32(2, publications);
}

struct TestFlash {
  uint8_t bytes[8]{};
  unsigned prepares = 0;
  bool published = false;

  uint32_t capacity() const { return sizeof bytes; }
  uint16_t chip() const { return 7; }
  uint16_t revision() const { return 3; }
  uint32_t installedVersion() const { return 1; }
  bool prepare(const Image &) { ++prepares; return true; }
  bool store(uint32_t offset, const uint8_t *data, size_t length) {
    memcpy(bytes + offset, data, length);
    return true;
  }
  bool read(uint32_t offset, uint8_t *data, size_t length) {
    memcpy(data, bytes + offset, length);
    return true;
  }
  bool publish(const Image &) { published = true; return true; }
};

static void test_dispatch_filters_and_responds_to_update_frames() {
  using namespace sfbus;
  Receiver<1> receiver;
  TestFlash flash;
  Frame reply{};
  const auto send = [&](uint8_t addr, uint8_t cmd, const void *payload, uint8_t length) {
    Frame request{addr, cmd, length, {}};
    memcpy(request.data, payload, length);
    return dispatch(request, 3, receiver, flash, reply);
  };
  const uint8_t payload[] = {1, 2, 3, 4, 5, 6, 7, 8};
  const BeginMsg begin{23, sizeof payload, crc32(payload, sizeof payload), 2, 7, 3, 0};
  TEST_ASSERT_FALSE(send(4, C_UPDATE_BEGIN, &begin, sizeof begin));
  TEST_ASSERT_FALSE(send(ADDR_BCAST, C_UPDATE_BEGIN, &begin, sizeof begin));
  TEST_ASSERT_FALSE(send(3, C_UPDATE_BEGIN | REPLY, &begin, sizeof begin));
  TEST_ASSERT_TRUE(send(3, C_UPDATE_BEGIN, &begin, sizeof begin - 1));
  TEST_ASSERT_EQUAL_UINT8(uint8_t(Result::invalid), reply.data[4]);
  TEST_ASSERT_EQUAL_UINT32(0, flash.prepares);
  TEST_ASSERT_TRUE(send(3, C_UPDATE_BEGIN, &begin, sizeof begin));
  TEST_ASSERT_EQUAL_UINT8(3, reply.addr);
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_BEGIN | REPLY, reply.cmd);
  TEST_ASSERT_EQUAL_UINT8(uint8_t(Result::ok), reply.data[4]);

  const TransferMsg transfer{23};
  TEST_ASSERT_TRUE(send(3, C_UPDATE_QUERY, &transfer, sizeof transfer));
  TEST_ASSERT_EQUAL_UINT8(sizeof(QueryReply), reply.len);
  TEST_ASSERT_EQUAL_UINT32(sizeof payload, read32(reply.data + 9));
  const DataPrefix prefix{23, 0};
  uint8_t chunk[sizeof prefix + sizeof payload];
  memcpy(chunk, &prefix, sizeof prefix);
  memcpy(chunk + sizeof prefix, payload, sizeof payload);
  TEST_ASSERT_FALSE(send(ADDR_BCAST, C_UPDATE_DATA, chunk, sizeof chunk));
  TEST_ASSERT_EQUAL_UINT8_ARRAY(payload, flash.bytes, sizeof payload);
  const Frame beforeEnd = reply;
  TEST_ASSERT_FALSE(send(ADDR_BCAST, C_UPDATE_END, &transfer, sizeof transfer));
  TEST_ASSERT_EQUAL_UINT8(beforeEnd.cmd, reply.cmd);
  TEST_ASSERT_EQUAL_UINT8(beforeEnd.len, reply.len);
  TEST_ASSERT_EQUAL_UINT8_ARRAY(beforeEnd.data, reply.data, reply.len);
  TEST_ASSERT_TRUE(send(3, C_UPDATE_END, &transfer, sizeof transfer));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_END | REPLY, reply.cmd);
  TEST_ASSERT_EQUAL_UINT8(sizeof(ReplyMsg), reply.len);
  TEST_ASSERT_EQUAL_UINT32(23, read32(reply.data));
  TEST_ASSERT_EQUAL_UINT8(uint8_t(Result::ok), reply.data[4]);
  TEST_ASSERT_FALSE(send(ADDR_BCAST, C_UPDATE_COMMIT, &transfer, sizeof transfer));
  TEST_ASSERT_FALSE(flash.published);
  TEST_ASSERT_TRUE(send(3, C_UPDATE_COMMIT, &transfer, sizeof transfer));
  TEST_ASSERT_EQUAL_UINT8(uint8_t(Result::ok), reply.data[4]);
  TEST_ASSERT_TRUE(flash.published);
}

// ---- bootloader v2: the reset window, and what Ping says about the slot ---------------------------------

// A bus for heldAtReset(): bytes become readable at their arrival time, and the clock moves 100 us a read.
struct WindowBus {
  struct Arrival { uint32_t us; uint8_t byte; };
  Arrival wire[512];
  size_t count = 0, next = 0;
  uint32_t nowUs = 0;
  uint32_t reads = 0;

  void frame(uint32_t atMs, uint8_t addr, uint8_t cmd, const void *payload = nullptr, uint8_t length = 0) {
    uint8_t bytes[sfbus::MAX_FRAME];
    const size_t size = sfbus::encode(bytes, addr, cmd, payload, length);
    for (size_t i = 0; i < size; ++i) wire[count++] = {atMs * 1000 + uint32_t(i) * 40, bytes[i]};
  }
  void noise(uint32_t atMs, uint8_t byte) { wire[count++] = {atMs * 1000, byte}; }
  bool held(uint32_t startMs = 0) {
    sfbus::Parser parser;
    nowUs = startMs * 1000;
    const bool result = heldAtReset(parser,
        [&] { ++reads; nowUs += 100; return next < count && wire[next].us <= nowUs ? int(wire[next++].byte) : -1; },
        [&] { return nowUs / 1000; });
    return result;
  }
  uint32_t elapsedMs(uint32_t startMs = 0) const { return nowUs / 1000 - startMs; }
};

static void test_reset_window_holds_only_on_the_broadcast_hold() {
  using namespace sfbus;
  { WindowBus bus;                                    // a quiet bus: the window runs out and the application starts
    TEST_ASSERT_FALSE(bus.held());
    TEST_ASSERT_EQUAL_UINT32(HOLD_WINDOW_MS, bus.elapsedMs());
    TEST_ASSERT_TRUE(bus.reads > 100); }               // it kept listening for the whole window
  { WindowBus bus;                                    // the controller's hold, repeated: the first one inside wins
    for (uint32_t at = 3; at < 200; at += HOLD_PERIOD_MS) bus.frame(at, ADDR_BCAST, C_UPDATE_HOLD);
    TEST_ASSERT_TRUE(bus.held());
    TEST_ASSERT_TRUE(bus.elapsedMs() < 10); }          // no need to wait the window out
  { WindowBus bus;                                    // one hold late in the window still counts
    bus.frame(HOLD_WINDOW_MS - 2, ADDR_BCAST, C_UPDATE_HOLD);
    TEST_ASSERT_TRUE(bus.held()); }
  { WindowBus bus;                                    // one after the window does not
    bus.frame(HOLD_WINDOW_MS + 1, ADDR_BCAST, C_UPDATE_HOLD);
    TEST_ASSERT_FALSE(bus.held()); }
  { WindowBus bus;                                    // ordinary traffic at power-up never holds a module
    const uint8_t seed = 5;
    bus.frame(1, ADDR_BCAST, C_UNASSIGN);
    bus.frame(6, ADDR_NEW, C_DISCOVER, &seed, 1);
    bus.frame(12, 3, C_UPDATE_ENTER);
    bus.frame(18, ADDR_BCAST, C_STOP);
    bus.frame(24, ADDR_BCAST, C_UPDATE_HOLD | REPLY);
    bus.frame(30, 3, C_UPDATE_HOLD);                   // addressed: not the broadcast
    bus.frame(36, ADDR_BCAST, C_UPDATE_HOLD, &seed, 1);   // with a payload: not the command
    TEST_ASSERT_FALSE(bus.held()); }
  { WindowBus bus;                                    // noise and a damaged frame first, then a good hold
    for (uint32_t i = 0; i < 20; ++i) bus.noise(1, uint8_t(0x5a + i));
    bus.frame(8, ADDR_BCAST, C_UPDATE_HOLD);
    bus.wire[bus.count - 1].byte ^= 0xff;              // its CRC is wrong
    bus.frame(20, ADDR_BCAST, C_UPDATE_HOLD);
    TEST_ASSERT_TRUE(bus.held());
    TEST_ASSERT_TRUE(bus.elapsedMs() >= 20); }
  { WindowBus bus;                                    // across the millis() wrap
    const uint32_t start = UINT32_MAX / 1000 - 20;     // the fake clock's last 20 ms
    TEST_ASSERT_FALSE(bus.held(start)); }
  // The window is short next to what the controller already waits after power returns, and several holds fit.
  TEST_ASSERT_TRUE(HOLD_WINDOW_MS / HOLD_PERIOD_MS >= 4);
  TEST_ASSERT_TRUE(HOLD_WINDOW_MS <= 100);
}

static void test_ping_reports_no_version_once_the_slot_is_being_replaced() {
  SlotVersions slot;
  TEST_ASSERT_EQUAL_UINT32(0, slot.shown);            // no application: nothing to report, nothing to protect
  TEST_ASSERT_EQUAL_UINT32(0, slot.floor);
  slot.booted(0x0102);
  TEST_ASSERT_EQUAL_UINT32(0x0102, slot.shown);
  TEST_ASSERT_EQUAL_UINT32(0x0102, slot.floor);
  slot.replacing();                                   // BEGIN accepted: the old image is gone from here on
  TEST_ASSERT_EQUAL_UINT32(0, slot.shown);            // an interrupted transfer must not pass for "installed"
  TEST_ASSERT_EQUAL_UINT32(0x0102, slot.floor);       // but a retry still can't go below it without the flag
  TEST_ASSERT_TRUE(validateTarget({16, 0, 0x0101, 7, 3}, 64, 7, 3, slot.floor, false) == Validation::downgrade);
  TEST_ASSERT_TRUE(validateTarget({16, 0, 0x0101, 7, 3}, 64, 7, 3, slot.floor, true) == Validation::ok);
  slot.erased();                                      // ERASE: any version may follow
  TEST_ASSERT_EQUAL_UINT32(0, slot.shown);
  TEST_ASSERT_EQUAL_UINT32(0, slot.floor);
  TEST_ASSERT_TRUE(validateTarget({16, 0, 0x0001, 7, 3}, 64, 7, 3, slot.floor, false) == Validation::ok);
}

// The bootloader can't be updated over the bus, so its wire format is fixed for good: v1 boards in service
// must stay discoverable and updatable by every later controller. Pin what they rely on.
static void test_bootloader_v1_wire_format_is_frozen() {
  using namespace sfbus;
  TEST_ASSERT_EQUAL_UINT32(250000, BAUD);
  TEST_ASSERT_EQUAL_UINT(23, sizeof(Ping));
  TEST_ASSERT_EQUAL_UINT(13, LEGACY_PING_BYTES);
  TEST_ASSERT_EQUAL_UINT8(8, DISCOVER_SLOTS);
  TEST_ASSERT_EQUAL_UINT32(2000, SLOT_US);
  TEST_ASSERT_EQUAL_UINT(64, CHUNK_BYTES);
  TEST_ASSERT_EQUAL_UINT(20, HEADER_BYTES);
  TEST_ASSERT_EQUAL_UINT8(14, C_DISCOVER);
  TEST_ASSERT_EQUAL_UINT8(15, C_ASSIGN);
  TEST_ASSERT_EQUAL_UINT8(16, C_UNASSIGN);
  TEST_ASSERT_EQUAL_UINT8(17, C_ADVANCE);
  TEST_ASSERT_EQUAL_UINT8(18, C_UPDATE_ENTER);
  TEST_ASSERT_EQUAL_UINT8(19, C_UPDATE_BEGIN);
  TEST_ASSERT_EQUAL_UINT8(20, C_UPDATE_DATA);
  TEST_ASSERT_EQUAL_UINT8(21, C_UPDATE_END);
  TEST_ASSERT_EQUAL_UINT8(22, C_UPDATE_QUERY);
  TEST_ASSERT_EQUAL_UINT8(23, C_UPDATE_COMMIT);
  TEST_ASSERT_EQUAL_UINT8(24, C_UPDATE_ERASE);
  // Added for bootloader v2, after everything a v1 bootloader knows.
  TEST_ASSERT_EQUAL_UINT8(25, C_UPDATE_HOLD);
  TEST_ASSERT_EQUAL_UINT8(26, C_UPDATE_EXIT);
  // A v1 bootloader and an application both leave the new commands unanswered.
  Receiver<1> receiver;
  struct NoFlash {
    uint32_t capacity() const { return 0; }
    uint16_t chip() const { return 0; }
    uint16_t revision() const { return 0; }
    uint32_t installedVersion() const { return 0; }
    bool prepare(const Image &) { return false; }
    bool store(uint32_t, const uint8_t *, size_t) { return false; }
    bool read(uint32_t, uint8_t *, size_t) { return false; }
    bool publish(const Image &) { return false; }
  } flash;
  Frame reply{};
  TEST_ASSERT_FALSE(dispatch(Frame{ADDR_BCAST, C_UPDATE_HOLD, 0, {}}, 3, receiver, flash, reply));
  TEST_ASSERT_FALSE(dispatch(Frame{3, C_UPDATE_EXIT, 0, {}}, 3, receiver, flash, reply));
  // The controller reads a v1 bootloader's Ping (23 bytes) and the first firmware's (13).
  uint8_t bytes[sizeof(Ping)] = {5, 1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 9, 0, 0, 0, 1, 0, 0x60, 4, 3, 0};
  Ping ping{};
  TEST_ASSERT_TRUE(decodePing(bytes, sizeof bytes, ping));
  TEST_ASSERT_EQUAL_UINT32(9, ping.applicationVersion);
  TEST_ASSERT_EQUAL_UINT16(1, ping.bootloaderVersion);
  TEST_ASSERT_EQUAL_HEX16(0x460, ping.chip);
  TEST_ASSERT_EQUAL_UINT16(3, ping.revision);
  TEST_ASSERT_TRUE(decodePing(bytes, LEGACY_PING_BYTES, ping));
  TEST_ASSERT_EQUAL_UINT16(0, ping.bootloaderVersion);
}

// The application reports the bootloader it runs behind, from the word that bootloader left in the mailbox.
static void test_application_reads_the_bootloader_version_from_the_handover() {
  TEST_ASSERT_EQUAL_UINT16(1, bootloaderVersionFrom(0));              // a v1 bootloader clears the word
  TEST_ASSERT_EQUAL_UINT16(2, bootloaderVersionFrom(handoverWord(2)));
  TEST_ASSERT_EQUAL_UINT16(0xfffe, bootloaderVersionFrom(handoverWord(0xfffe)));
  TEST_ASSERT_EQUAL_UINT16(1, bootloaderVersionFrom(0x53464254));     // the update request, never a version
  TEST_ASSERT_EQUAL_UINT16(1, bootloaderVersionFrom(0xffffffff));
  TEST_ASSERT_EQUAL_UINT16(1, bootloaderVersionFrom(handoverWord(0)));   // version 0 means "no bootloader" in Ping
  TEST_ASSERT_EQUAL_UINT16(1, bootloaderVersionFrom(2));              // the tag has to be there
}

static void test_boot_requires_valid_identity_vectors_and_crc() {
  const BootSlot slot{0x08002000, 0x20000000, 8184, 7, 2};
  uint8_t application[] = {0xf8, 0x1f, 0x00, 0x20, 0x09, 0x20, 0x00, 0x08, 0x00, 0xbf};
  uint32_t header[] = {0x31504653u, sizeof application, crc32(application, sizeof application),
                       1, 0x00020007};
  const auto *bytes = reinterpret_cast<const uint8_t *>(header);
  Image image{};
  TEST_ASSERT_TRUE(bootable(bytes, application, sizeof application, slot, image));
  TEST_ASSERT_EQUAL_UINT32(1, image.version);
  TEST_ASSERT_FALSE(bootable(bytes, application, sizeof application - 1, slot, image));
  header[4] = 0x00030007;
  TEST_ASSERT_FALSE(bootable(bytes, application, sizeof application, slot, image));
  header[4] = 0x00020007;
  application[9] ^= 1;
  TEST_ASSERT_FALSE(bootable(bytes, application, sizeof application, slot, image));
  application[4] &= ~1u;
  header[2] = crc32(application, sizeof application);
  TEST_ASSERT_FALSE(bootable(bytes, application, sizeof application, slot, image));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_crc_and_target_checks);
  RUN_TEST(test_begin_wire_format);
  RUN_TEST(test_missing_chunks_and_retries);
  RUN_TEST(test_receiver_keeps_progress_through_retries);
  RUN_TEST(test_receiver_preserves_only_valid_transfer_progress);
  RUN_TEST(test_commit_verifies_flash_before_publishing);
  RUN_TEST(test_dispatch_filters_and_responds_to_update_frames);
  RUN_TEST(test_reset_window_holds_only_on_the_broadcast_hold);
  RUN_TEST(test_ping_reports_no_version_once_the_slot_is_being_replaced);
  RUN_TEST(test_bootloader_v1_wire_format_is_frozen);
  RUN_TEST(test_application_reads_the_bootloader_version_from_the_handover);
  RUN_TEST(test_boot_requires_valid_identity_vectors_and_crc);
  return UNITY_END();
}
