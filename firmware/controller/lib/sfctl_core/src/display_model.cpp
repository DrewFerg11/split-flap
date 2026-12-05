#include "display_model.h"

#include <algorithm>
#include <utility>

namespace sfctl {

const char *DisplayModel::load(JsonVariantConst json, uint8_t maxAddress) {
  const auto drumConfig = json["drums"].as<JsonObjectConst>();
  const auto cellConfig = json["cells"].as<JsonArrayConst>();
  if (!drumConfig.size() || !cellConfig.size()) return "expected drums and cells";
  if (cellConfig.size() > maxAddress || drumConfig.size() > maxAddress) return "board exceeds the address limit";

  DisplayModel board;
  for (JsonPairConst entry : drumConfig) {
    const auto items = entry.value().as<JsonArrayConst>();
    if (!items.size() || items.size() > 64 || !entry.key().size())
      return "drums need a name and 1 to 64 flaps";
    Drum drum{entry.key().c_str(), {}};
    for (JsonVariantConst item : items) {
      if (!item.is<std::string>()) return "drum items must be strings";
      std::string text = item.as<std::string>();
      if (drum.items.empty() && !text.empty()) return "flap zero must be blank";
      if (!text.empty() && std::find(drum.items.begin(), drum.items.end(), text) != drum.items.end())
        return "drum item is ambiguous";
      drum.items.push_back(std::move(text));
    }
    board.drums.push_back(std::move(drum));
  }

  bool usedAddress[256]{};
  for (JsonVariantConst entry : cellConfig) {
    if (!entry["row"].is<uint16_t>() || !entry["column"].is<uint16_t>() ||
        !entry["address"].is<uint8_t>() || !entry["drum"].is<std::string>())
      return "a cell needs row, column, address and drum";
    const CellPosition position{entry["row"].as<uint16_t>(), entry["column"].as<uint16_t>()};
    const auto address = entry["address"].as<uint8_t>();
    if (!position.row || !position.column) return "row and column start at one";
    if (!address || address > maxAddress || usedAddress[address]) return "cell address is invalid or repeated";
    ModuleUid uid{};
    if (!entry["uid"].isUnbound() && !parseUid(entry["uid"], uid)) return "cell UID is invalid";
    for (const auto &cell : board.cells) {
      if (uid != ModuleUid{} && cell.uid == uid) return "cell UID is repeated";
      if (cell.position.row == position.row && cell.position.column == position.column)
        return "cell position is repeated";
    }
    const auto name = entry["drum"].as<std::string>();
    const auto drum = std::find_if(board.drums.begin(), board.drums.end(),
                                   [&name](const Drum &d) { return d.id == name; });
    if (drum == board.drums.end()) return "cell names an unknown drum";

    usedAddress[address] = true;
    board.rowCount = std::max(board.rowCount, position.row);
    board.columnCount = std::max(board.columnCount, position.column);
    board.cells.push_back({position, address, size_t(drum - board.drums.begin()), -1, uid});
  }
  *this = std::move(board);
  return nullptr;
}

uint16_t DisplayModel::rowForAddress(uint8_t address, const ModuleUid &uid) const {
  for (const auto &cell : cells)
    if (uid != ModuleUid{} && cell.uid == uid) return cell.position.row;
  for (const auto &cell : cells)
    if (cell.uid == ModuleUid{} && cell.address == address) return cell.position.row;
  return 0;
}

CellError DisplayModel::setCell(CellPosition position, const std::string &item) {
  for (auto &cell : cells) {
    if (cell.position.row != position.row || cell.position.column != position.column) continue;
    const auto &items = drums[cell.drum].items;
    const auto match = std::find(items.begin(), items.end(), item);
    if (match == items.end()) return CellError::unknownItem;
    cell.staged = int(match - items.begin());
    return CellError::none;
  }
  return CellError::missingCell;
}

bool DisplayModel::hasUid(const ModuleUid &uid) const {
  return uid != ModuleUid{} &&
         std::any_of(cells.begin(), cells.end(), [&](const Cell &cell) { return cell.uid == uid; });
}

size_t DisplayModel::takePlan(DisplayMove *moves) {
  size_t count = 0;
  for (auto &cell : cells) {
    if (cell.staged < 0) continue;
    moves[count++] = {cell.position, cell.address, uint8_t(cell.staged), uint8_t(drums[cell.drum].items.size()), cell.uid};
    cell.staged = -1;
  }
  return count;
}

}  // namespace sfctl
