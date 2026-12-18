#pragma once

#include <ArduinoJson.h>
#include <cstddef>
#include <cstdint>

namespace sfctl::ota {

bool begin(bool busReady);
void status(JsonObject output);
void homeAssistantState(JsonObject output);
bool configure(JsonObjectConst input);
bool install();
bool checkNow();                       // check the catalog now (daily checks must be enabled)
bool listApps(bool prereleases);      // fetch the catalog's apps for this board; status() lists them
bool installApp(const char *project);  // install a listed app, replacing the running one if it differs

using Read = int (*)(void *context, uint8_t *buffer, size_t capacity);
const char *upload(size_t size, bool replaceApp, Read read, void *context);

}  // namespace sfctl::ota
