#include "board_io.h"

#if CONFIG_IDF_TARGET_ESP32S3
#include <driver/gpio.h>
#include <esp_adc/adc_cali_scheme.h>
#include <esp_adc/adc_oneshot.h>

namespace sfctl::carrier {
namespace {

// Arduino's analogReadMilliVolts() keeps one calibration per ADC unit, so readings at mixed attenuations come out
// wrong. These boards use three.
constexpr adc_atten_t ATTENUATION[] = {ADC_ATTEN_DB_0, ADC_ATTEN_DB_6, ADC_ATTEN_DB_12};
constexpr int FULL_SCALE_MV[] = {950, 1750, 3100};
constexpr int CHANNELS = 10, SAMPLES = 4;

adc_oneshot_unit_handle_t unit = nullptr;
adc_cali_handle_t calibration[3]{};
int8_t channelRange[CHANNELS] = {-1, -1, -1, -1, -1, -1, -1, -1, -1, -1};

bool channelOf(int gpio, adc_channel_t &channel) {
  adc_unit_t found;
  return adc_oneshot_io_to_channel(gpio, &found, &channel) == ESP_OK && found == ADC_UNIT_1 && channel < CHANNELS;
}

BoardId readId() {
  BoardId id;
#ifdef SFCTL_BOARD_RAIL
  id.board = Board::rail;   // QEMU has no ADC
#else
  constexpr int ID_PIN = 3, MINI_PIN = 11;
  if (!beginAdc(ID_PIN, AdcRange::mv3100, true)) return id;
  delay(5);
  id.millivolts = adcMillivolts(ID_PIN);
  if (id.millivolts < 0) return id;
  if (inMiniBand(id.millivolts)) {
    pinMode(MINI_PIN, INPUT_PULLDOWN);
    delay(5);
    id.miniPin = digitalRead(MINI_PIN) == HIGH;
  }
  id.board = boardFromId(id.millivolts, id.miniPin);
#endif
  return id;
}

}  // namespace

bool beginAdc(int gpio, AdcRange range, bool pullDown) {
  const auto index = unsigned(range);
  adc_channel_t channel;
  if (!channelOf(gpio, channel)) return false;
  if (!unit) {
    adc_oneshot_unit_init_cfg_t config{};
    config.unit_id = ADC_UNIT_1;
    if (adc_oneshot_new_unit(&config, &unit) != ESP_OK) return false;
  }
  if (!calibration[index]) {
    adc_cali_curve_fitting_config_t config{};
    config.unit_id = ADC_UNIT_1;
    config.atten = ATTENUATION[index];
    config.bitwidth = ADC_BITWIDTH_12;
    if (adc_cali_create_scheme_curve_fitting(&config, &calibration[index]) != ESP_OK) calibration[index] = nullptr;
  }
  adc_oneshot_chan_cfg_t config{};
  config.atten = ATTENUATION[index];
  config.bitwidth = ADC_BITWIDTH_12;
  if (adc_oneshot_config_channel(unit, channel, &config) != ESP_OK) return false;
  // Configuring the channel floats the pin, so the pull-down comes after it.
  if (pullDown && gpio_pulldown_en(gpio_num_t(gpio)) != ESP_OK) return false;
  channelRange[channel] = int8_t(index);
  return true;
}

int adcMillivolts(int gpio) {
  adc_channel_t channel;
  if (!unit || !channelOf(gpio, channel) || channelRange[channel] < 0) return -1;
  const int index = channelRange[channel];
  int total = 0;
  for (int i = 0; i < SAMPLES; ++i) {
    int raw;
    if (adc_oneshot_read(unit, channel, &raw) != ESP_OK) return -1;
    total += raw;
  }
  const int raw = total / SAMPLES;
  int millivolts;
  if (calibration[index] && adc_cali_raw_to_voltage(calibration[index], raw, &millivolts) == ESP_OK) return millivolts;
  return raw * FULL_SCALE_MV[index] / 4095;   // a chip without calibration data
}

const BoardId &boardId() {
  static const BoardId id = readId();
  return id;
}

}  // namespace sfctl::carrier
#endif
