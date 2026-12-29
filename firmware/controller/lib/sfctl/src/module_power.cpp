#include "module_power.h"

#if CONFIG_IDF_TARGET_ESP32S3
#include <Arduino.h>
#include <atomic>
#include <esp_system.h>
#include "board_io.h"
#include "console_io.h"
#include "i2c_registers.h"
#include "sfctl.h"

namespace sfctl::carrier {
namespace {

constexpr uint32_t STEP_MS = 10, SHUNT_MS = 50, CHECK_MS = 250;
constexpr uint8_t MISSES = 3;   // reads in a row before a monitor counts as gone

Pins hardware;
void (*publishSnapshot)(const Snapshot &) = nullptr;
std::atomic<PowerCommand> requested{PowerCommand::none};
RTC_NOINIT_ATTR uint32_t memory;   // ModulePower::memo(), kept over a restart

struct Readings {
  PowerInputs inputs;
  Power power;
  bool moduleValid = false;
};

// controller-direct: an INA226 on the whole board's 12 V. Its latched over-limit alert opens the switch in hardware.
// Reading Mask/Enable releases that latch and writing Configuration restarts the comparison, so both happen only here
// in arm() and logTrip(), with the switch already off.
class DirectSense {
 public:
  bool begin() {
    Wire.begin(hardware.i2cSda, hardware.i2cScl, 100000);
    Wire.setTimeOut(15);
    return beginAdc(hardware.moduleSense, AdcRange::mv1750) && beginAdc(hardware.tripSense, AdcRange::mv3100);
  }

  void sample(uint32_t now, bool enabled, Readings &out) {
    if (!enabled && !armed && now - armAt >= CHECK_MS) {
      armAt = now;
      armed = arm();
    }
    bool ok = read16(INA, INA_BUS, bus);
    if (ok && now - shuntAt >= SHUNT_MS) {
      shuntAt = now;
      ok = shuntValid = read16(INA, INA_SHUNT, shunt);
    }
    if (ok && armed && now - checkAt >= CHECK_MS) {
      checkAt = now;
      uint16_t config, calibration, limit;
      ok = read16(INA, INA_CONFIG, config) && read16(INA, INA_CALIBRATION, calibration) && read16(INA, INA_LIMIT, limit);
      if (ok && !matches(config, calibration, limit)) armed = false;   // the monitor has reset
    }
    const int module = adcMillivolts(hardware.moduleSense), trip = adcMillivolts(hardware.tripSense);
    ok = ok && module >= 0 && trip >= 0;
    misses = ok ? 0 : misses < MISSES ? misses + 1 : MISSES;
    if (misses >= MISSES) armed = false;

    out.inputs.monitorReady = armed && (enabled || !misses);   // a start wants fresh readings
    out.inputs.inputValid = misses < MISSES;
    out.inputs.inputMv = uint16_t(std::min<uint32_t>(UINT16_MAX, uint32_t(bus) * 5 / 4));
    out.moduleValid = module >= 0;
    if (module >= 0) out.inputs.moduleMv = dividerMv(module);
    out.inputs.trip = trip > TRIP_MV;
    out.power = reading(out.inputs.inputValid, bus, shuntValid, static_cast<int16_t>(shunt),
                        DirectMonitor::SHUNT_MICRO_OHMS);
  }

  // The switch is already off. Reports whether the monitor's alert caused it, and leaves it to be armed again.
  void logTrip() {
    uint16_t mask = 0;
    const bool read = read16(INA, INA_MASK, mask);
    Console.printf("module power: current monitor alert flag %s\n", !read ? "unreadable" : mask & 0x0010 ? "set" : "clear");
    armed = false;
  }

 private:
  bool armed = false, shuntValid = false;
  uint8_t misses = 0;
  uint16_t bus = 0, shunt = 0;
  uint32_t armAt = 0 - CHECK_MS, checkAt = 0, shuntAt = 0;

  static bool matches(uint16_t config, uint16_t calibration, uint16_t limit) {
    return DirectMonitor::configMatches(config) && calibration == DirectMonitor::CALIBRATION &&
           limit == DirectMonitor::LIMIT;
  }

  static bool arm() {
    uint16_t config, calibration, limit, mask;
    return write16(INA, INA_CONFIG, DirectMonitor::CONFIG) &&
           write16(INA, INA_CALIBRATION, DirectMonitor::CALIBRATION) &&
           write16(INA, INA_LIMIT, DirectMonitor::LIMIT) && write16(INA, INA_MASK, DirectMonitor::MASK) &&
           read16(INA, INA_CONFIG, config) && read16(INA, INA_CALIBRATION, calibration) &&
           read16(INA, INA_LIMIT, limit) && read16(INA, INA_MASK, mask) && matches(config, calibration, limit) &&
           DirectMonitor::maskMatches(mask);
  }
};

// controller-mini: the eFuse protects itself and stays off after a trip until its enable pin goes low and high again.
class MiniSense {
 public:
  bool begin() {
    return beginAdc(hardware.moduleSense, AdcRange::mv1750) && beginAdc(hardware.inputSense, AdcRange::mv3100) &&
           beginAdc(hardware.moduleCurrent, AdcRange::mv950);
  }

  void sample(uint32_t, bool enabled, Readings &out) {
    const int module = adcMillivolts(hardware.moduleSense), input = adcMillivolts(hardware.inputSense);
    const int current = adcMillivolts(hardware.moduleCurrent);
    const bool ok = module >= 0 && input >= 0;
    misses = ok ? 0 : misses < MISSES ? misses + 1 : MISSES;
    out.inputs.inputValid = misses < MISSES;
    out.inputs.monitorReady = enabled ? out.inputs.inputValid : !misses;
    if (input >= 0) out.inputs.inputMv = dividerMv(input);
    if (module >= 0) out.inputs.moduleMv = dividerMv(module);
    out.moduleValid = module >= 0;
    out.power.voltageValid = out.inputs.inputValid;
    out.power.volts = out.inputs.inputMv / 1000.0f;
    out.power.currentValid = enabled && ok && current >= 0;
    out.power.amps = out.power.currentValid ? imonAmps(current) : 0;
    out.power.watts = out.power.amps * out.inputs.moduleMv / 1000.0f;
  }

  void logTrip() {}

 private:
  uint8_t misses = 0;
};

const char *stateText(const ModulePower &power) {
  if (power.up()) return "on";
  if (power.starting()) return "starting";
  if (power.switchedOff()) return "switched off";
  return power.latched() ? "off until switched on again" : "off";
}

template <typename Sense>
void run(void *) {
  static Sense sense;
  const bool ready = sense.begin();
  const auto cause = esp_reset_reason();
  ModulePower power(hardware.tripSense < 0);
  power.restore(memory, cause == ESP_RST_POWERON, cause == ESP_RST_SW || cause == ESP_RST_USB);
  power.begin(millis());
  Snapshot current;
  current.hasSwitch = true;
  Readings now;
  const char *lastState = nullptr;
  PowerFault lastFault = PowerFault::none;
  for (;;) {
    const uint32_t time = millis();
    const bool wasEnabled = power.enabled(), wasUp = power.up();
    sense.sample(time, wasEnabled, now);
    if (!ready) now.inputs.monitorReady = false;
    power.command(requested.exchange(PowerCommand::none), time);
    power.update(time, now.inputs);
    // Off before anything else; on only once the attempt is on record.
    if (!power.enabled()) digitalWrite(hardware.modulePower, LOW);
    memory = power.memo();
    if (power.enabled()) digitalWrite(hardware.modulePower, HIGH);
    setBusPower(power.up());
    if (wasUp && !power.up()) ++current.losses;
    if (wasEnabled && power.fault() == PowerFault::tripped) sense.logTrip();

    const char *state = stateText(power);
    if (state != lastState || power.fault() != lastFault) {
      lastState = state;
      lastFault = power.fault();
      Console.printf("module power: %s%s%s (supply %.1f V, modules %.1f V, %.2f A)\n", state,
                     lastFault == PowerFault::none ? "" : ". ", faultText(lastFault), now.inputs.inputMv / 1000.0f,
                     now.inputs.moduleMv / 1000.0f, now.power.currentValid ? now.power.amps : 0.0f);
    }
    current.power = now.power;
    current.rail = power.up() ? RailState::on : power.starting() ? RailState::settling : RailState::off;
    current.alert = power.latched();
    current.fault = power.fault();
    current.switchState = state;
    current.moduleValid = now.moduleValid;
    current.moduleVolts = now.inputs.moduleMv / 1000.0f;
    publishSnapshot(current);
    vTaskDelay(pdMS_TO_TICKS(STEP_MS));
  }
}

}  // namespace

bool beginModulePower(const Pins &pins, void (*publish)(const Snapshot &)) {
  hardware = pins;
  publishSnapshot = publish;
  pinMode(hardware.modulePower, OUTPUT);
  digitalWrite(hardware.modulePower, LOW);
  setBusPower(false);
  return xTaskCreate(hardware.tripSense >= 0 ? run<DirectSense> : run<MiniSense>, "sfpower", 4096, nullptr,
                     tskIDLE_PRIORITY + 2, nullptr) == pdPASS;
}

void requestModulePower(PowerCommand command) { requested.store(command); }

}  // namespace sfctl::carrier
#endif
