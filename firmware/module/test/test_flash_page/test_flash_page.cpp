// flash_page.h: merging 64-byte bus chunks into 128-byte pages, and erasing a range by sectors and pages.
#include <string.h>
#include <unity.h>
#include <vector>
#include "flash_page.h"

using flashPage::Action;

void setUp() {}
void tearDown() {}

static constexpr size_t PAGE = 128;

// A tiny page-programmed flash: one page, blank after erase, programmable only when blank.
struct Flash {
  uint8_t page[PAGE];
  int erases = 0, programs = 0;
  Flash() { memset(page, 0xFF, sizeof page); }
  void write(size_t offset, const uint8_t *bytes, size_t length) {
    uint8_t merged[PAGE];
    const auto action = flashPage::merge(page, PAGE, offset, bytes, length, merged);
    if (action == Action::none) return;
    if (action == Action::eraseAndProgram) { memset(page, 0xFF, sizeof page); erases++; }
    for (size_t i = 0; i < PAGE; ++i) TEST_ASSERT_EQUAL_HEX8(0xFF, page[i]);   // programmed only when blank
    memcpy(page, merged, sizeof page);
    programs++;
  }
};

static void fill(uint8_t *bytes, size_t length, uint8_t seed) {
  for (size_t i = 0; i < length; ++i) bytes[i] = uint8_t(seed + i * 7);
}

static void test_first_chunk_into_a_blank_page_only_programs() {
  Flash flash;
  uint8_t chunk[64];
  fill(chunk, sizeof chunk, 1);
  flash.write(0, chunk, sizeof chunk);
  TEST_ASSERT_EQUAL(0, flash.erases);
  TEST_ASSERT_EQUAL(1, flash.programs);
  TEST_ASSERT_EQUAL_MEMORY(chunk, flash.page, sizeof chunk);
  for (size_t i = 64; i < PAGE; ++i) TEST_ASSERT_EQUAL_HEX8(0xFF, flash.page[i]);
}

static void test_second_chunk_keeps_the_first() {
  Flash flash;
  uint8_t a[64], b[64];
  fill(a, sizeof a, 1);
  fill(b, sizeof b, 99);
  flash.write(0, a, sizeof a);
  flash.write(64, b, sizeof b);
  TEST_ASSERT_EQUAL(1, flash.erases);
  TEST_ASSERT_EQUAL_MEMORY(a, flash.page, 64);
  TEST_ASSERT_EQUAL_MEMORY(b, flash.page + 64, 64);
}

static void test_chunks_in_any_order_and_repeated() {
  Flash flash;
  uint8_t a[64], b[64];
  fill(a, sizeof a, 3);
  fill(b, sizeof b, 200);
  flash.write(64, b, sizeof b);
  flash.write(0, a, sizeof a);
  const int programs = flash.programs;
  flash.write(64, b, sizeof b);            // a retry of a stored chunk changes nothing
  flash.write(0, a, sizeof a);
  TEST_ASSERT_EQUAL(programs, flash.programs);
  TEST_ASSERT_EQUAL_MEMORY(a, flash.page, 64);
  TEST_ASSERT_EQUAL_MEMORY(b, flash.page + 64, 64);
}

static void test_old_image_bytes_are_replaced() {
  Flash flash;
  uint8_t old[PAGE], fresh[64];
  fill(old, sizeof old, 50);
  flash.write(0, old, sizeof old);
  fill(fresh, sizeof fresh, 7);
  flash.write(64, fresh, sizeof fresh);    // the other half still holds the old image until its chunk arrives
  TEST_ASSERT_EQUAL_MEMORY(old, flash.page, 64);
  TEST_ASSERT_EQUAL_MEMORY(fresh, flash.page + 64, 64);
}

static void test_short_last_chunk() {
  Flash flash;
  uint8_t tail[20];
  fill(tail, sizeof tail, 9);
  flash.write(64, tail, sizeof tail);
  TEST_ASSERT_EQUAL_MEMORY(tail, flash.page + 64, sizeof tail);
  for (size_t i = 0; i < 64; ++i) TEST_ASSERT_EQUAL_HEX8(0xFF, flash.page[i]);
}

static void test_writing_erased_bytes_onto_a_blank_page_does_nothing() {
  uint8_t blank[PAGE], ones[64], merged[PAGE];
  memset(blank, 0xFF, sizeof blank);
  memset(ones, 0xFF, sizeof ones);
  TEST_ASSERT_EQUAL(int(Action::none), int(flashPage::merge(blank, PAGE, 0, ones, sizeof ones, merged)));
}

struct Step { uint32_t address; bool sector; };

static std::vector<Step> walk(uint32_t start, uint32_t end) {
  std::vector<Step> steps;
  TEST_ASSERT_TRUE(flashPage::eraseRange(start, end, 128, 4096, [&](uint32_t a, bool s) {
    steps.push_back({a, s});
    return true;
  }));
  return steps;
}

static void test_erase_range_uses_sectors_then_pages() {
  // The PY32 application slot: 0x08002000 up to the metadata page at 0x0800F800.
  const auto steps = walk(0x08002000, 0x0800F800);
  size_t sectors = 0, pages = 0;
  uint32_t next = 0x08002000;
  for (const auto &step : steps) {
    TEST_ASSERT_EQUAL_HEX32(next, step.address);
    next += step.sector ? 4096 : 128;
    (step.sector ? sectors : pages)++;
  }
  TEST_ASSERT_EQUAL_HEX32(0x0800F800, next);
  TEST_ASSERT_EQUAL(13, sectors);           // 0x08002000-0x0800EFFF
  TEST_ASSERT_EQUAL(16, pages);             // 0x0800F000-0x0800F7FF
}

static void test_erase_range_unaligned_start_uses_pages_up_to_a_sector() {
  const auto steps = walk(0x08000F80, 0x08002000);
  TEST_ASSERT_EQUAL(2, steps.size());
  TEST_ASSERT_FALSE(steps[0].sector);
  TEST_ASSERT_EQUAL_HEX32(0x08001000, steps[1].address);
  TEST_ASSERT_TRUE(steps[1].sector);
}

static void test_erase_range_stops_on_error() {
  int calls = 0;
  TEST_ASSERT_FALSE(flashPage::eraseRange(0x08002000, 0x08004000, 128, 4096, [&](uint32_t, bool) {
    return ++calls < 1;
  }));
  TEST_ASSERT_EQUAL(1, calls);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_first_chunk_into_a_blank_page_only_programs);
  RUN_TEST(test_second_chunk_keeps_the_first);
  RUN_TEST(test_chunks_in_any_order_and_repeated);
  RUN_TEST(test_old_image_bytes_are_replaced);
  RUN_TEST(test_short_last_chunk);
  RUN_TEST(test_writing_erased_bytes_onto_a_blank_page_does_nothing);
  RUN_TEST(test_erase_range_uses_sectors_then_pages);
  RUN_TEST(test_erase_range_unaligned_start_uses_pages_up_to_a_sector);
  RUN_TEST(test_erase_range_stops_on_error);
  return UNITY_END();
}
