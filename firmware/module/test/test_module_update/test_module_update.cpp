#include <unity.h>
#include "module_update.h"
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

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_crc_and_target_checks);
  RUN_TEST(test_begin_wire_format);
  RUN_TEST(test_missing_chunks_and_retries);
  return UNITY_END();
}
