#pragma once

#include <ArduinoJson.h>
#include "module_uid.h"
#include <stdint.h>
#include <string>
#include <vector>

namespace sfctl {

struct CellPosition {
  uint16_t row;
  uint16_t column;
};

struct DisplayMove {
  CellPosition cell;
  uint8_t address;
  uint8_t flap;
  uint8_t flapCount;
  ModuleUid uid{};
};

enum class CellError { none, missingCell, unknownItem, wrongTask };

class DisplayModel {
 public:
  // On error the current board and staged changes stay intact.
  const char *load(JsonVariantConst json, uint8_t maxAddress);

  uint16_t rows() const { return rowCount; }
  uint16_t columns() const { return columnCount; }
  uint16_t rowForAddress(uint8_t address, const ModuleUid &uid = {}) const;
  CellError setCell(CellPosition cell, const std::string &item);

  // The caller provides room for up to maxAddress moves. Successful staging replaces any
  // previous target for the cell. Taking the plan clears its staged changes.
  bool hasUid(const ModuleUid &uid) const;
  size_t takePlan(DisplayMove *moves);

 private:
  struct Drum { std::string id; std::vector<std::string> items; };
  struct Cell {
    CellPosition position;
    uint8_t address;
    size_t drum;
    int staged;
    ModuleUid uid;
  };

  std::vector<Drum> drums;
  std::vector<Cell> cells;
  uint16_t rowCount = 0, columnCount = 0;
};

}  // namespace sfctl
