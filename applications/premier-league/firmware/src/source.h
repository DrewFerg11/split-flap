#pragma once

#include "league.h"

namespace epl {

// espnCards: the ESPN scoreboard read only for yellow cards, next to premierleague.com's games.
enum class Feed : uint8_t { pulseStandings, pulseMatches, espnStandings, espnMatches, espnCards };

struct Fetch {
  bool ok = false;
  // The CDN served an old copy. Up to about 10 minutes old it is refreshing the copy (ask again soon);
  // older, the origin is failing (the CDN may serve a copy for up to a day).
  bool refreshing = false;
  bool stale = false;
  unsigned retrySeconds = 0;  // from Retry-After or a 429
};

// GETs one feed over HTTPS and reads it into 'table' (standings feeds) or 'games' (match feeds).
Fetch fetch(const char *url, Feed feed, Data &table, Matches &games);

}  // namespace epl
