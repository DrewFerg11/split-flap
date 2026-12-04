#pragma once

#include <time.h>
#include <stdint.h>
#include <stddef.h>
#include "network_policy.h"

namespace sfctl {

struct Pins;

struct ClockReading {
  bool synced;
  time_t epoch;
  struct tm local;
};

namespace network {

enum class Provision : uint8_t { idle, joining, saved, failed };

struct Status {
  NetworkState state;
  Provision provision;
  uint32_t token;
  uint32_t ip;
  int32_t rssi;
  char hostname[64];
};

bool begin(const Pins &pins);
bool up();
ClockReading clock();
void tickLed(uint32_t now, bool busUp);
Status status();
uint32_t setCredentials(const char *ssid, const char *password);
struct ScanItem { char ssid[33]; int32_t rssi; bool secured; };
constexpr size_t MAX_SCAN_ITEMS = 24;
uint32_t requestScan();
bool scanResults(uint32_t scan, ScanItem *items, size_t &count);
bool forget();

}  // namespace network
}  // namespace sfctl
