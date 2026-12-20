#include "source.h"

#include <Arduino.h>
#include <algorithm>
#include <cstdlib>
#include <esp_crt_bundle.h>
#include <esp_http_client.h>
#include <strings.h>

namespace epl {
namespace {

// Both CDNs normally answer within their max-age (30 s and 6 s). premierleague.com's
// stale-while-revalidate=600 can hand out one older copy while the CDN refreshes; past that, its
// stale-if-error=86400 means the origin is down.
constexpr unsigned long FRESH_SECONDS = 120;
constexpr unsigned long REFRESH_SECONDS = 660;

struct Reader {
  esp_http_client_handle_t client;
  uint32_t started = millis();
  size_t remaining = 256 * 1024;
  char buffer[512];
  size_t next = 0, used = 0;

  int read() {
    if (next == used) {
      if (!remaining || millis() - started >= 20000) return -1;
      const int count = esp_http_client_read(client, buffer, std::min(remaining, sizeof buffer));
      if (count <= 0) return -1;
      next = 0;
      used = count;
      remaining -= count;
    }
    return static_cast<unsigned char>(buffer[next++]);
  }

  size_t readBytes(char *output, size_t length) {
    size_t i = 0;
    while (i < length) {
      const int byte = read();
      if (byte < 0) break;
      output[i++] = static_cast<char>(byte);
    }
    return i;
  }
};

bool number(const char *text, unsigned long &value) {
  char *end = nullptr;
  value = strtoul(text, &end, 10);
  return end != text && !*end;
}

esp_err_t onHeader(esp_http_client_event_t *event) {
  if (event->event_id != HTTP_EVENT_ON_HEADER) return ESP_OK;
  auto &result = *static_cast<Fetch *>(event->user_data);
  unsigned long value;
  if (!strcasecmp(event->header_key, "Retry-After") && number(event->header_value, value))
    result.retrySeconds = unsigned(std::min(value, 86400ul));
  else if (!strcasecmp(event->header_key, "Age") && number(event->header_value, value)) {
    result.refreshing = value > FRESH_SECONDS && value <= REFRESH_SECONDS;
    result.stale = value > REFRESH_SECONDS;
  }
  return ESP_OK;
}

bool standingsFeed(Feed feed) { return feed == Feed::pulseStandings || feed == Feed::espnStandings; }
bool pulseFeed(Feed feed) { return feed == Feed::pulseStandings || feed == Feed::pulseMatches; }

}  // namespace

Fetch fetch(const char *url, Feed feed, Data &table, Matches &games) {
  Fetch result;
  esp_http_client_config_t config{};
  config.url = url;
  config.timeout_ms = 5000;
  config.disable_auto_redirect = true;
  config.crt_bundle_attach = esp_crt_bundle_attach;
  config.user_agent = "split-flap-display (+https://github.com/DrewFerg11/split-flap)";
  config.user_data = &result;
  config.event_handler = onHeader;
  auto client = esp_http_client_init(&config);
  if (!client) return result;
  if (esp_http_client_open(client, 0) == ESP_OK) {
    esp_http_client_fetch_headers(client);
    const int code = esp_http_client_get_status_code(client);
    if (code == 200 && !result.refreshing && !result.stale) {
      Reader input{client};
      auto filter = pulseFeed(feed) ? pulseFilter(standingsFeed(feed)) : espnFilter(standingsFeed(feed));
      JsonDocument document;
      if (!deserializeJson(document, input, DeserializationOption::Filter(filter),
                           DeserializationOption::NestingLimit(NESTING_LIMIT))) {
        const auto root = document.as<JsonObjectConst>();
        switch (feed) {
          case Feed::pulseStandings: result.ok = readPulseStandings(root, table); break;
          case Feed::pulseMatches: result.ok = readPulseMatches(root, games); break;
          case Feed::espnStandings: result.ok = readEspnStandings(root, table); break;
          case Feed::espnMatches:
          case Feed::espnCards: result.ok = readEspnMatches(root, games); break;
        }
      }
    } else if (code == 429) {
      result.retrySeconds = std::max(result.retrySeconds, 120u);
    }
    esp_http_client_close(client);
  }
  esp_http_client_cleanup(client);
  return result;
}

}  // namespace epl
