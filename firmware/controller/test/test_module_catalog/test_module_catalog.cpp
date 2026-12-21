#include <unity.h>
#include "module_catalog.h"

using namespace sfctl::catalog;

void setUp() {}
void tearDown() {}

static void test_image_names() {
  TEST_ASSERT_TRUE(validImageName("app-py32-1.2.0.sfp"));
  TEST_ASSERT_TRUE(validImageName("a.sfp"));
  TEST_ASSERT_FALSE(validImageName(nullptr));
  TEST_ASSERT_FALSE(validImageName(".sfp"));
  TEST_ASSERT_FALSE(validImageName(".hidden.sfp"));
  TEST_ASSERT_FALSE(validImageName("image.bin"));
  TEST_ASSERT_FALSE(validImageName("../x.sfp"));
  TEST_ASSERT_FALSE(validImageName("dir/x.sfp"));
  TEST_ASSERT_FALSE(validImageName("with space.sfp"));
  TEST_ASSERT_FALSE(validImageName("aaaaaaaaaaaaaaaaaaaaaaaaaaaa.sfp"));   // 32 characters
  TEST_ASSERT_TRUE(validImageName("aaaaaaaaaaaaaaaaaaaaaaaaaaa.sfp"));     // 31
}

static void test_newest_by_chip_and_revision() {
  const ImageInfo images[] = {{2, 0x466, 2}, {5, 0x1000, 3}, {7, 0x466, 2}, {9, 0x1000, 4}, {0, 0x466, 2}};
  TEST_ASSERT_EQUAL(2, newest(images, 5, 0x466, 2));
  TEST_ASSERT_EQUAL(1, newest(images, 5, 0x1000, 3));
  TEST_ASSERT_EQUAL(3, newest(images, 5, 0x1000, 4));
  TEST_ASSERT_EQUAL(-1, newest(images, 5, 0x466, 3));
  TEST_ASSERT_EQUAL(-1, newest(images, 0, 0x466, 2));
}

static void test_newest_tie_keeps_first() {
  const ImageInfo images[] = {{4, 0x1000, 3}, {4, 0x1000, 3}};
  TEST_ASSERT_EQUAL(0, newest(images, 2, 0x1000, 3));
}

static void test_outdated() {
  const ImageInfo image{5, 0x1000, 3};
  TEST_ASSERT_TRUE(outdated(1, 4, &image));
  TEST_ASSERT_TRUE(outdated(1, 0, &image));            // erased: no application
  TEST_ASSERT_FALSE(outdated(1, 5, &image));
  TEST_ASSERT_FALSE(outdated(1, 6, &image));           // newer than anything held
  TEST_ASSERT_FALSE(outdated(0, 1, &image));           // no bootloader: cannot update over the bus
  ImageInfo release{};
  release.version = 0x00010001;                        // 0.1.0-rc.1
  TEST_ASSERT_FALSE(outdated(1, 5, &release));         // a development build isn't replaced by a release
  TEST_ASSERT_TRUE(outdated(1, 5, &release, false));   // unless dev builds aren't kept (Modules page, Advanced)
  TEST_ASSERT_TRUE(outdated(1, 0, &release));          // erased is still out of date
  TEST_ASSERT_TRUE(outdated(1, 0x00010000, &release)); // releases compare as before
  TEST_ASSERT_FALSE(outdated(1, 1, nullptr));          // nothing held for its chip
}

static void test_erase_confirmation() {
  TEST_ASSERT_TRUE(confirmsErase("erase 3", 3));
  TEST_ASSERT_TRUE(confirmsErase("  erase  12 ", 12));
  TEST_ASSERT_FALSE(confirmsErase("erase 3", 4));
  TEST_ASSERT_FALSE(confirmsErase("erase", 3));
  TEST_ASSERT_FALSE(confirmsErase("Erase 3", 3));
  TEST_ASSERT_FALSE(confirmsErase("erase 3x", 3));
  TEST_ASSERT_FALSE(confirmsErase("erase 03", 30));
  TEST_ASSERT_TRUE(confirmsErase("erase 03", 3));
  TEST_ASSERT_FALSE(confirmsErase(nullptr, 3));
  TEST_ASSERT_FALSE(confirmsErase("erase 123456", 12345));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_image_names);
  RUN_TEST(test_newest_by_chip_and_revision);
  RUN_TEST(test_newest_tie_keeps_first);
  RUN_TEST(test_outdated);
  RUN_TEST(test_erase_confirmation);
  return UNITY_END();
}
