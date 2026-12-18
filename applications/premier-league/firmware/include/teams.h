#pragma once

#include <cstdint>

namespace epl {

// Each source's team ID for every club on the name drum (2026/27), from data-sources.md. Match on IDs,
// never names: each source spells clubs differently. premierleague.com IDs stay the same from season to
// season; update this table with the name flaps when clubs are promoted or relegated.
struct Team {
  uint16_t premierLeague;
  uint16_t espn;
  const char *flap;
};

inline constexpr Team TEAMS[] = {
  {3, 359, "ARSENAL"},        {7, 362, "ASTON VILLA"},    {91, 349, "BOURNEMOUTH"},  {94, 337, "BRENTFORD"},
  {36, 331, "BRIGHTON"},      {8, 363, "CHELSEA"},        {9, 388, "COVENTRY CITY"}, {31, 384, "CRYSTAL PALACE"},
  {11, 368, "EVERTON"},       {54, 370, "FULHAM"},        {88, 306, "HULL CITY"},    {40, 373, "IPSWICH TOWN"},
  {2, 357, "LEEDS UNITED"},   {14, 364, "LIVERPOOL"},     {43, 382, "MAN CITY"},     {1, 360, "MAN UNITED"},
  {4, 361, "NEWCASTLE"},      {17, 393, "NOTT'M FOREST"}, {56, 366, "SUNDERLAND"},   {6, 367, "TOTTENHAM"},
};

}  // namespace epl
