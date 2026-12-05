#include <esp_app_desc.h>
#include <esp_idf_version.h>
#include <sdkconfig.h>
#include "version.h"

static_assert(sizeof(SFCTL_IDENTITY) <= sizeof(esp_app_desc_t::project_name), "Firmware identity is too long");
static_assert(sizeof(SFCTL_VERSION) <= sizeof(esp_app_desc_t::version), "Firmware version is too long");

#if CONFIG_IDF_TARGET_ESP32S3 && !CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE
#error "The controller requires a bootloader with automatic OTA rollback"
#endif

extern "C" const esp_app_desc_t esp_app_desc __attribute__((section(".rodata_desc"), used)) = {
  .magic_word = ESP_APP_DESC_MAGIC_WORD,
  .version = SFCTL_VERSION,
  .project_name = SFCTL_IDENTITY,
  .idf_ver = SFCTL_LITERAL(ESP_IDF_VERSION_MAJOR) "." SFCTL_LITERAL(ESP_IDF_VERSION_MINOR) "." SFCTL_LITERAL(ESP_IDF_VERSION_PATCH),
};

// Arduino normally validates immediately in initArduino(). The OTA task checks health first.
extern "C" bool verifyRollbackLater() { return true; }
