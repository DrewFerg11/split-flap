#include <array>
#include <cstdio>
#include <fstream>
#include <string>
#include <unity.h>

void setUp() {}
void tearDown() {}

struct Partition {
  char name[16];
  char type[8];
  char subtype[8];
  unsigned offset;
  unsigned size;
};

static void test_s3_flash_layout() {
  std::ifstream csv("partitions-s3.csv");
  TEST_ASSERT_TRUE_MESSAGE(csv.is_open(), "Could not open partitions-s3.csv");

  std::array<Partition, 5> partitions{};
  size_t count = 0;
  for (std::string line; std::getline(csv, line);) {
    const auto start = line.find_first_not_of(" \t\r");
    if (start == std::string::npos || line[start] == '#') continue;
    TEST_ASSERT_TRUE_MESSAGE(count < partitions.size(), "Unexpected partition");
    auto &p = partitions[count++];
    TEST_ASSERT_EQUAL_INT_MESSAGE(5, std::sscanf(line.c_str(),
      " %15[^ ,\t] , %7[^ ,\t] , %7[^ ,\t] , %x , %x",
      p.name, p.type, p.subtype, &p.offset, &p.size), line.c_str());
  }
  TEST_ASSERT_EQUAL_UINT(partitions.size(), count);

  const auto &[nvs, otadata, app0, app1, littlefs] = partitions;
  TEST_ASSERT_EQUAL_STRING("nvs", nvs.name);
  TEST_ASSERT_EQUAL_STRING("data", nvs.type);
  TEST_ASSERT_EQUAL_STRING("nvs", nvs.subtype);
  TEST_ASSERT_EQUAL_HEX32(0x9000, nvs.offset);
  TEST_ASSERT_EQUAL_HEX32(0x5000, nvs.size);

  TEST_ASSERT_EQUAL_STRING("otadata", otadata.name);
  TEST_ASSERT_EQUAL_STRING("data", otadata.type);
  TEST_ASSERT_EQUAL_STRING("ota", otadata.subtype);
  TEST_ASSERT_EQUAL_HEX32(0x2000, otadata.size);

  TEST_ASSERT_EQUAL_STRING("app", app0.type);
  TEST_ASSERT_EQUAL_STRING("ota_0", app0.subtype);
  TEST_ASSERT_EQUAL_STRING("app", app1.type);
  TEST_ASSERT_EQUAL_STRING("ota_1", app1.subtype);
  TEST_ASSERT_EQUAL_HEX32(0x10000, app0.offset);
  TEST_ASSERT_EQUAL_HEX32(0x400000, app0.size);
  TEST_ASSERT_EQUAL_HEX32(app0.size, app1.size);

  TEST_ASSERT_EQUAL_STRING("spiffs", littlefs.name);
  TEST_ASSERT_EQUAL_STRING("data", littlefs.type);
  TEST_ASSERT_EQUAL_STRING("spiffs", littlefs.subtype);
  TEST_ASSERT_EQUAL_HEX32(0x1000000, littlefs.offset + littlefs.size);

  for (size_t i = 1; i < partitions.size(); i++) {
    TEST_ASSERT_EQUAL_HEX32(partitions[i - 1].offset + partitions[i - 1].size, partitions[i].offset);
  }
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_s3_flash_layout);
  return UNITY_END();
}
