#pragma once

#include "league.h"
#include <ctime>

namespace epl {

struct Fetch {
  bool ok = false;
  unsigned retrySeconds = 0;
};

class DataSource {
 public:
  virtual ~DataSource() = default;
  virtual Fetch standings(const char *key, Data &output) = 0;
  virtual Fetch matches(const char *key, time_t now, Data &output) = 0;
};

class FootballData final : public DataSource {
 public:
  Fetch standings(const char *key, Data &output) override;
  Fetch matches(const char *key, time_t now, Data &output) override;
};

}  // namespace epl
