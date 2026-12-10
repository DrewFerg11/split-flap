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
  RUN_TEST(test_boot_requires_valid_identity_vectors_and_crc);
  return UNITY_END();
}
