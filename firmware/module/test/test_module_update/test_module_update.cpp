#include <unity.h>
#include "module_update.h"
#include "sfbus.h"

using namespace sfbus::update;
static_assert(CHUNK_BYTES + sizeof(uint32_t) <= sfbus::MAX_PAYLOAD, "update chunk exceeds a frame");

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
  RUN_TEST(test_missing_chunks_and_retries);
  return UNITY_END();
}
