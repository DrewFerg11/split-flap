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
  char ssid[33];
  char timezone[96];
};

bool begin(const Pins &pins);
bool up();
// Radio off (NVS sfnet/radio_off = 1): Wi-Fi never starts; setup requests are refused.
bool radioOff();
bool setRadio(bool on);  // saves the setting; applies at the next restart
ClockReading clock();
void tickLed(uint32_t now, bool busUp);
Status status();
uint32_t setCredentials(const char *ssid, const char *password);
bool setProfile(const char *ssid, const char *password, const char *hostname, const char *timezone);
struct ScanItem { char ssid[33]; int32_t rssi; bool secured; };
constexpr size_t MAX_SCAN_ITEMS = 24;
uint32_t requestScan();
bool scanResults(uint32_t scan, ScanItem *items, size_t &count);
bool forget();
bool startSetup();

}  // namespace network
}  // namespace sfctl
