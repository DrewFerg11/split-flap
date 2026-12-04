#include <unity.h>
#include "display_commit.h"

using namespace sfctl;

void setUp() {}
void tearDown() {}

static const char *validBoard = R"({
  "drums": {"names":["","HOME","AWAY"], "digits":["","0","1"]},
  "cells": [
    {"row":1,"column":1,"address":1,"drum":"names"},
    {"row":30,"column":2,"address":64,"drum":"digits"}
  ]
})";

static void loadBoard(DisplayModel &board, const char *input) {
  JsonDocument doc;
  TEST_ASSERT_FALSE(deserializeJson(doc, input));
  TEST_ASSERT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
}

static void test_loads_sparse_rows_and_resolves_drums() {
  DisplayModel board;
  loadBoard(board, validBoard);
  TEST_ASSERT_EQUAL_UINT16(30, board.rows());
  TEST_ASSERT_EQUAL_UINT16(2, board.columns());
  TEST_ASSERT_EQUAL(CellError::missingCell, board.setCell({30, 1}, "1"));
  TEST_ASSERT_EQUAL(CellError::unknownItem, board.setCell({30, 2}, "HOME"));
  TEST_ASSERT_EQUAL(CellError::none, board.setCell({30, 2}, "1"));

  DisplayMove moves[64]{};
  TEST_ASSERT_EQUAL_UINT(1, board.takePlan(moves));
  TEST_ASSERT_EQUAL_UINT8(64, moves[0].address);
  TEST_ASSERT_EQUAL_UINT8(2, moves[0].flap);
  TEST_ASSERT_EQUAL_UINT8(3, moves[0].flapCount);
  TEST_ASSERT_EQUAL_UINT16(30, moves[0].cell.row);
  TEST_ASSERT_EQUAL_UINT(0, board.takePlan(moves));
}

static void test_plan_keeps_only_latest_valid_target_per_cell() {
  DisplayModel board;
  loadBoard(board, validBoard);
  TEST_ASSERT_EQUAL(CellError::none, board.setCell({1, 1}, "AWAY"));
  TEST_ASSERT_EQUAL(CellError::none, board.setCell({1, 1}, ""));
  TEST_ASSERT_EQUAL(CellError::unknownItem, board.setCell({1, 1}, "OTHER"));
  DisplayMove moves[64]{};
  TEST_ASSERT_EQUAL_UINT(1, board.takePlan(moves));
  TEST_ASSERT_EQUAL_UINT8(0, moves[0].flap);
}

static void test_invalid_board_leaves_previous_board_and_plan() {
  DisplayModel board;
  loadBoard(board, validBoard);
  TEST_ASSERT_EQUAL(CellError::none, board.setCell({30, 2}, "0"));

  JsonDocument doc;
  TEST_ASSERT_FALSE(deserializeJson(doc, validBoard));
  doc["cells"][1]["address"] = 1;
  TEST_ASSERT_NOT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
  doc["cells"][1]["address"] = 65;
  TEST_ASSERT_NOT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
  doc["cells"][1]["address"] = 64;
  doc["drums"]["digits"][0] = "0";
  TEST_ASSERT_NOT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
  doc["drums"]["digits"][0] = "";
  doc["cells"][1]["drum"] = "unknown";
  TEST_ASSERT_NOT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
  doc["cells"][1]["drum"] = "digits";
  doc["cells"][1]["row"] = 1;
  doc["cells"][1]["column"] = 1;
  TEST_ASSERT_NOT_NULL(board.load(doc.as<JsonVariantConst>(), 64));
  TEST_ASSERT_EQUAL_UINT16(30, board.rows());
  DisplayMove moves[64]{};
  TEST_ASSERT_EQUAL_UINT(1, board.takePlan(moves));
  TEST_ASSERT_EQUAL_UINT8(1, moves[0].flap);
}

static void test_completion_requires_the_expected_flap_and_done_reason() {
  const DisplayMove move{{1, 1}, 1, 0, 52};
  sfbus::Status status{};
  status.flapX100 = 5199;
  TEST_ASSERT_FALSE(showsFlap(status, move));
  status.flags = sfbus::F_HOMED;
  TEST_ASSERT_TRUE(showsFlap(status, move));
  status.stop = sfbus::R_USER;
  TEST_ASSERT_EQUAL(MoveError::stoppedShort, finishedMove(status, move));
  status.stop = sfbus::R_DONE;
  TEST_ASSERT_EQUAL(MoveError::none, finishedMove(status, move));
  status.flapX100 = 100;
  TEST_ASSERT_EQUAL(MoveError::stoppedShort, finishedMove(status, move));
}

static void test_completion_uses_the_later_status_when_the_command_reply_is_lost() {
  const DisplayMove move{{1, 1}, 1, 3, 52};
  sfbus::Status status{};
  status.flags = sfbus::F_HOMED;
  status.flapX100 = 300;
  status.stop = sfbus::R_DONE;
  TEST_ASSERT_EQUAL(MoveError::none, finishedMove(status, move, false));
  status.stop = sfbus::R_STALL;
  TEST_ASSERT_EQUAL(MoveError::stoppedShort, finishedMove(status, move, false));
  status.stop = sfbus::R_NONE;
  TEST_ASSERT_EQUAL(MoveError::noReply, finishedMove(status, move, false));

  status.stop = sfbus::R_NOTHOMED;
  TEST_ASSERT_EQUAL(MoveError::notHomed, finishedMove(status, move));
  TEST_ASSERT_EQUAL(MoveError::notHomed, finishedMove(status, move, false));
  status.stop = sfbus::R_DONE;
  status.flags = 0;
  TEST_ASSERT_EQUAL(MoveError::notHomed, finishedMove(status, move));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_loads_sparse_rows_and_resolves_drums);
  RUN_TEST(test_plan_keeps_only_latest_valid_target_per_cell);
  RUN_TEST(test_invalid_board_leaves_previous_board_and_plan);
  RUN_TEST(test_completion_requires_the_expected_flap_and_done_reason);
  RUN_TEST(test_completion_uses_the_later_status_when_the_command_reply_is_lost);
  return UNITY_END();
}
