#include <unity.h>

#include "module_update_image.h"

using namespace sfbus::update;

void setUp() {}
void tearDown() {}

static void test_image_inspection_checks_size_crc_and_reads() {
  uint8_t file[HEADER_BYTES + CHUNK_BYTES + 3] = {
    'S', 'F', 'P', '1', CHUNK_BYTES + 3, 0, 0, 0,
    0, 0, 0, 0, 2, 0, 0, 0, 7, 0, 3, 0,
  };
  file[sizeof file - 1] = 0x74;
  const uint32_t crc = crc32(file + HEADER_BYTES, sizeof file - HEADER_BYTES);
  for (unsigned i = 0; i < 4; ++i) file[8 + i] = uint8_t(crc >> (i * 8));

  unsigned reads = 0;
  const auto read = [&](size_t offset, uint8_t *bytes, size_t length) {
    ++reads;
    if (offset > sizeof file || length > sizeof file - offset || length > CHUNK_BYTES) return false;
    memcpy(bytes, file + offset, length);
    return true;
  };

  Image image{};
  TEST_ASSERT_TRUE(sfctl::inspectModuleImage(sizeof file - 1, 128, read, image) == Validation::invalid);
  TEST_ASSERT_TRUE(sfctl::inspectModuleImage(sizeof file, 64, read, image) == Validation::tooLarge);
  TEST_ASSERT_EQUAL_UINT32(2, reads);
  file[sizeof file - 1] ^= 1;
  TEST_ASSERT_TRUE(sfctl::inspectModuleImage(sizeof file, 128, read, image) == Validation::badCrc);
  TEST_ASSERT_EQUAL_UINT32(0, image.size);
  file[sizeof file - 1] ^= 1;
  TEST_ASSERT_TRUE(sfctl::inspectModuleImage(sizeof file, 128, read, image) == Validation::ok);
  TEST_ASSERT_EQUAL_UINT32(CHUNK_BYTES + 3, image.size);
  TEST_ASSERT_EQUAL_UINT32(2, image.version);
  TEST_ASSERT_EQUAL_UINT16(7, image.chip);
  TEST_ASSERT_EQUAL_UINT16(3, image.revision);
  TEST_ASSERT_EQUAL_UINT32(8, reads);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_image_inspection_checks_size_crc_and_reads);
  return UNITY_END();
}
