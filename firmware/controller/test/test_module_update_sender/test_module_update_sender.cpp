#include <unity.h>

#include "module_update_sender.h"

using namespace sfbus;
using namespace sfbus::update;
using sfctl::ModuleUpdateSender;

void setUp() {}
void tearDown() {}

static void test_broadcast_retries_and_final_chunk() {
  ModuleUpdateSender sender(14, 68);
  Frame frame{};
  const auto read = [](uint32_t offset, uint8_t *bytes, size_t length) {
    memset(bytes, offset, length);
    return true;
  };
  const auto failRead = [](uint32_t, uint8_t *, size_t) { return false; };
  TEST_ASSERT_FALSE(sender.next(frame, failRead));
  TEST_ASSERT_TRUE(sender.next(frame, read));
  TEST_ASSERT_EQUAL_UINT8(ADDR_BCAST, frame.addr);
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_DATA, frame.cmd);
  TEST_ASSERT_EQUAL_UINT8(sizeof(DataPrefix) + CHUNK_BYTES, frame.len);
  TEST_ASSERT_EQUAL_UINT32(14, read32(frame.data));
  TEST_ASSERT_EQUAL_UINT32(0, read32(frame.data + 4));
  TEST_ASSERT_TRUE(sender.next(frame, read));
  TEST_ASSERT_EQUAL_UINT32(0, read32(frame.data + 4));
  sender.advance();
  TEST_ASSERT_TRUE(sender.next(frame, read));
  TEST_ASSERT_EQUAL_UINT32(64, read32(frame.data + 4));
  TEST_ASSERT_EQUAL_UINT8(sizeof(DataPrefix) + 4, frame.len);
  TEST_ASSERT_EQUAL_UINT8(64, frame.data[frame.len - 1]);
  sender.advance();
  TEST_ASSERT_TRUE(sender.complete());
  TEST_ASSERT_FALSE(sender.next(frame, read));
}

static void test_repair_validates_range_and_transfer() {
  ModuleUpdateSender sender(14, 132);
  Frame query{3, C_UPDATE_QUERY | REPLY, sizeof(QueryReply), {}};
  const auto repair = [&](QueryReply reply) {
    memcpy(query.data, &reply, sizeof reply);
    return sender.repair(3, query);
  };
  TEST_ASSERT_FALSE(repair({{13, Result::ok}, 64, 64}));
  TEST_ASSERT_FALSE(repair({{14, Result::noTransfer}, 64, 64}));
  TEST_ASSERT_FALSE(repair({{14, Result::ok}, 32, 32}));
  TEST_ASSERT_FALSE(repair({{14, Result::ok}, 64, 4}));
  TEST_ASSERT_FALSE(repair({{14, Result::ok}, 64, UINT32_MAX}));
  TEST_ASSERT_FALSE(repair({{14, Result::ok}, 64, 0}));
  TEST_ASSERT_TRUE(repair({{14, Result::ok}, 64, 64}));
  TEST_ASSERT_FALSE(repair({{14, Result::ok}, 192, 64}));

  Frame data{};
  TEST_ASSERT_TRUE(sender.next(data, [](uint32_t, uint8_t *out, size_t size) {
    memset(out, 0, size);
    return true;
  }));
  TEST_ASSERT_EQUAL_UINT8(3, data.addr);
  TEST_ASSERT_EQUAL_UINT32(64, read32(data.data + 4));
  sender.advance();
  TEST_ASSERT_TRUE(sender.complete());
  TEST_ASSERT_TRUE(repair({{14, Result::ok}, 132, 0}));
  TEST_ASSERT_TRUE(sender.complete());
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_broadcast_retries_and_final_chunk);
  RUN_TEST(test_repair_validates_range_and_transfer);
  return UNITY_END();
}
