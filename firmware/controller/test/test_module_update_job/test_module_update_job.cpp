#include <unity.h>

#include "module_update_job.h"

using namespace sfbus;
using namespace sfbus::update;
using Job = sfctl::ModuleUpdateJob<2>;

void setUp() {}
void tearDown() {}

static bool readImage(uint32_t offset, uint8_t *bytes, size_t size) {
  memset(bytes, offset, size);
  return true;
}

template <typename Payload>
static Frame replyFor(const Frame &request, const Payload &body) {
  Frame reply{request.addr, uint8_t(request.cmd | REPLY), sizeof body, {}};
  memcpy(reply.data, &body, sizeof body);
  return reply;
}

static void test_job_repairs_and_commits_only_accepted_modules() {
  Job job({23, 68, 1, 2, 7, 3, 0});
  TEST_ASSERT_TRUE(job.add(3));
  TEST_ASSERT_FALSE(job.add(3));
  TEST_ASSERT_TRUE(job.add(4));
  Frame request{};
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(3, request.addr);
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_BEGIN, request.cmd);
  TEST_ASSERT_FALSE(job.next(request, readImage));
  job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(4, request.addr);
  job.finish(true, replyFor(request, ReplyMsg{23, Result::incompatible}));

  for (uint32_t offset = 0; offset < 68; offset += CHUNK_BYTES) {
    TEST_ASSERT_TRUE(job.next(request, readImage));
    TEST_ASSERT_EQUAL_UINT8(ADDR_BCAST, request.addr);
    TEST_ASSERT_EQUAL_UINT8(C_UPDATE_DATA, request.cmd);
    TEST_ASSERT_EQUAL_UINT32(offset, read32(request.data + 4));
    job.finish(true, {});
  }
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_END, request.cmd);
  job.finish(true, {});
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_QUERY, request.cmd);
  TEST_ASSERT_EQUAL_UINT8(3, request.addr);
  job.finish(true, replyFor(request, QueryReply{{23, Result::ok}, 64, 4}));

  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_DATA, request.cmd);
  TEST_ASSERT_EQUAL_UINT8(3, request.addr);
  TEST_ASSERT_EQUAL_UINT8(sizeof(DataPrefix) + 4, request.len);
  job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_QUERY, request.cmd);
  job.finish(true, replyFor(request, QueryReply{{23, Result::ok}, 68, 0}));
  TEST_ASSERT_TRUE(job.next(request, readImage));
  TEST_ASSERT_EQUAL_UINT8(C_UPDATE_COMMIT, request.cmd);
  job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  TEST_ASSERT_TRUE(job.done());
  TEST_ASSERT_TRUE(job.outcome(0) == Job::Outcome::committed);
  TEST_ASSERT_TRUE(job.outcome(1) == Job::Outcome::rejected);
  TEST_ASSERT_TRUE(job.result(1) == Result::incompatible);
}

static void test_job_bounds_repairs_without_progress() {
  Job job({23, 8, 1, 2, 7, 3, 0});
  TEST_ASSERT_TRUE(job.add(3));
  Frame request{};
  TEST_ASSERT_TRUE(job.next(request, readImage));
  job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  TEST_ASSERT_TRUE(job.next(request, readImage));
  job.finish(true, {});
  TEST_ASSERT_TRUE(job.next(request, readImage));
  job.finish(true, {});
  for (unsigned i = 0; i < 3; ++i) {
    TEST_ASSERT_TRUE(job.next(request, readImage));
    TEST_ASSERT_EQUAL_UINT8(C_UPDATE_QUERY, request.cmd);
    job.finish(true, replyFor(request, QueryReply{{23, Result::ok}, 0, 8}));
    TEST_ASSERT_TRUE(job.next(request, readImage));
    TEST_ASSERT_EQUAL_UINT8(C_UPDATE_DATA, request.cmd);
    job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  }
  TEST_ASSERT_TRUE(job.next(request, readImage));
  job.finish(true, replyFor(request, QueryReply{{23, Result::ok}, 0, 8}));
  TEST_ASSERT_TRUE(job.done());
  TEST_ASSERT_TRUE(job.outcome(0) == Job::Outcome::transportError);
}

static void test_transport_loss_ends_inflight_request() {
  Job job({23, 8, 1, 2, 7, 3, 0});
  TEST_ASSERT_TRUE(job.add(3));
  Frame request{};
  TEST_ASSERT_TRUE(job.next(request, readImage));
  job.transportLost();
  job.finish(true, replyFor(request, ReplyMsg{23, Result::ok}));
  TEST_ASSERT_TRUE(job.done());
  TEST_ASSERT_FALSE(job.next(request, readImage));
  TEST_ASSERT_TRUE(job.outcome(0) == Job::Outcome::transportError);
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_job_repairs_and_commits_only_accepted_modules);
  RUN_TEST(test_job_bounds_repairs_without_progress);
  RUN_TEST(test_transport_loss_ends_inflight_request);
  return UNITY_END();
}
