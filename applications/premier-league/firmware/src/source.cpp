#include "source.h"

#include <Arduino.h>
#include <algorithm>
#include <esp_crt_bundle.h>
#include <esp_http_client.h>
#include <cstdlib>
#include <strings.h>

namespace epl {
namespace {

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

Fetch fetch(const char *url, const char *key, Data &output, bool standings) {
  Fetch result;
  esp_http_client_config_t config{};
  config.url = url;
  config.timeout_ms = 5000;
  config.disable_auto_redirect = true;
  config.crt_bundle_attach = esp_crt_bundle_attach;
  config.user_data = &result;
  config.event_handler = [](esp_http_client_event_t *event) -> esp_err_t {
    if (event->event_id == HTTP_EVENT_ON_HEADER && !strcasecmp(event->header_key, "Retry-After")) {
      char *end = nullptr;
      const auto seconds = strtoul(event->header_value, &end, 10);
      if (end != event->header_value && !*end)
        static_cast<Fetch *>(event->user_data)->retrySeconds = std::min(seconds, 86400ul);
    }
    return ESP_OK;
  };
  auto client = esp_http_client_init(&config);
  if (!client) return result;
  if (esp_http_client_set_header(client, "X-Auth-Token", key) == ESP_OK &&
      esp_http_client_open(client, 0) == ESP_OK) {
    esp_http_client_fetch_headers(client);
    const int code = esp_http_client_get_status_code(client);
    if (code == 200) {
      Reader input{client};
      auto filter = responseFilter(standings);
      JsonDocument document;
      if (!deserializeJson(document, input, DeserializationOption::Filter(filter))) {
        result.ok = standings ? readStandings(document.as<JsonObjectConst>(), output) :
                                readMatches(document.as<JsonObjectConst>(), output);
      }
    } else if (code == 429) {
      result.retrySeconds = std::max(result.retrySeconds, 120u);
    }
    esp_http_client_close(client);
  }
  esp_http_client_cleanup(client);
  return result;
}

}  // namespace

Fetch FootballData::standings(const char *key, Data &output) {
  return fetch("https://api.football-data.org/v4/competitions/PL/standings", key, output, true);
}

Fetch FootballData::matches(const char *key, time_t now, Data &output) {
  char from[12], to[12], url[140];
  const time_t first = now - 7 * 86400, last = now + 7 * 86400;
  std::tm start{}, end{};
  if (!gmtime_r(&first, &start) || !gmtime_r(&last, &end) ||
      !strftime(from, sizeof from, "%F", &start) || !strftime(to, sizeof to, "%F", &end)) return {};
  snprintf(url, sizeof url, "https://api.football-data.org/v4/competitions/PL/matches?dateFrom=%s&dateTo=%s", from, to);
  return fetch(url, key, output, false);
}

}  // namespace epl
