#include "board_services.h"

#include <Arduino.h>
#include <Preferences.h>
#include <atomic>
#include <mutex>
#include "sfctl_network.h"
#include "console_io.h"
#include "ha.h"
#include "sfctl.h"
#include "start_limit.h"
#include "version.h"

#if CONFIG_IDF_TARGET_ESP32S3
#include <U8g2lib.h>
#include <Wire.h>
#include "board_io.h"
#include "i2c_registers.h"
#include "module_power.h"
#endif

namespace sfctl::carrier {
namespace {

struct Settings {
  uint32_t shunt = 0;
  uint8_t oled = 1;
  uint8_t statusLed = 64;
  uint8_t panelLed = 20;
  bool fan = false;
};

Settings profile;
std::atomic<uint8_t> statusDuty{64};
std::mutex lock;
Snapshot readings;
Modules moduleSummary;
char lastMessage[24]{};
bool supported = false;
bool monitorHasResponded = false;
StartBudget motorBudget{0, 0};   // 0 = this board has no motor limit
bool motorLimit = true;
bool panelBoard = false;   // controller-rail: shunt setting, panel and fan
QueueHandle_t actions;

#if CONFIG_IDF_TARGET_ESP32S3
constexpr uint8_t OLED = 0x3c, TEMPERATURE = 0x48;
constexpr uint8_t TEMP_VALUE = 0x00, TEMP_ID = 0x0f;
constexpr uint32_t SAMPLE_MS = 50, PANEL_MS = 250;
Pins hardware;
bool aliveLed = false, networkLed = false, fanPwm = false;
bool alertArmed = false;
Rail rail;
Panel panel;
U8G2_SSD1306_128X64_NONAME_1_HW_I2C ssd1306(U8G2_R0, U8X8_PIN_NONE);
U8G2_SH1106_128X64_NONAME_1_HW_I2C sh1106(U8G2_R0, U8X8_PIN_NONE);

bool probe(uint8_t address) {
  Wire.beginTransmission(address);
  return Wire.endTransmission() == 0;
}

void storeSnapshot(const Snapshot &current, uint32_t shunt) {
  std::lock_guard<std::mutex> guard(lock);
  readings = current;
  if (shunt != profile.shunt) readings.power.currentValid = false;
}

void publish(const Snapshot &current) {
  std::lock_guard<std::mutex> guard(lock);
  readings = current;
}

void samplePower(const Settings &settings, Snapshot &current, uint32_t now) {
  static uint8_t misses = 0;
  uint16_t voltage = 0, shunt = 0;
  const bool valid = read16(INA, INA_BUS, voltage);
  if (valid) {
    misses = 0;
    monitorHasResponded = true;
    if (!alertArmed && hardware.inaAlert >= 0) {
      // INA226 bus under-voltage alert, active-low and latched.
      alertArmed = write16(INA, INA_LIMIT, OFF_MV * 4 / 5) && write16(INA, INA_MASK, 0x1001);
      if (alertArmed) setBusPowerAlert(hardware.inaAlert);
    }
  } else if (misses < 3) {
    ++misses;
  }
  current.alert = alertArmed && digitalRead(hardware.inaAlert) == LOW;
  const bool readShunt = valid && settings.shunt && read16(INA, INA_SHUNT, shunt);
  current.power = reading(valid, voltage, readShunt, static_cast<int16_t>(shunt), settings.shunt);
  const bool monitorLost = monitorHasResponded && misses >= 3;
  const auto previous = current.rail;
  const bool lowAlert = current.alert && previous == RailState::on;
  const uint16_t mv = std::min<uint32_t>(UINT16_MAX, uint32_t(voltage) * 5 / 4);
  current.rail = rail.update(now, valid || monitorLost, (monitorLost || lowAlert) ? 0 : mv);
  if (current.rail == RailState::off && previous != RailState::off)
    ++current.losses;
  storeSnapshot(current, settings.shunt);
  setBusPower(current.rail == RailState::on || (!monitorHasResponded && current.rail == RailState::unknown));
  if (current.alert) {
    uint16_t ignored;
    read16(INA, INA_MASK, ignored);
  }
}

void sampleTemperature(const Settings &settings, Snapshot &current) {
  uint16_t id, raw;
  current.temperatureValid = settings.fan && read16(TEMPERATURE, TEMP_ID, id) && (id & 0x0fff) == 0x0117 &&
                             read16(TEMPERATURE, TEMP_VALUE, raw);
  if (current.temperatureValid) current.temperatureCentiC = int32_t(static_cast<int16_t>(raw)) * 100 / 128;
  current.fan = fanDuty(settings.fan, current.temperatureValid, current.temperatureCentiC);
  if (current.rail == RailState::off || current.rail == RailState::settling) current.fan = 0;
  if (fanPwm) ledcWrite(hardware.fanPwm, current.fan);
}

void textLine(U8G2 &oled, uint8_t row, const char *text) {
  oled.drawStr(0, 9 + row * 12, text);
}

void drawPanel(U8G2 &oled, const Snapshot &current) {
  Modules modules;
  char feedback[sizeof lastMessage];
  {
    std::lock_guard<std::mutex> guard(lock);
    modules = moduleSummary;
    strlcpy(feedback, lastMessage, sizeof feedback);
  }
  const auto net = network::status();
  const char *titles[] = {"Status", "Wi-Fi", "Power", "Modules", "Flaps", "Test", "Identify", "Reset"};
  char lines[3][26]{};
  const auto page = panel.page();
  switch (page) {
    case Page::status:
      snprintf(lines[0], sizeof lines[0], "%s", SFCTL_VERSION);
      snprintf(lines[1], sizeof lines[1], "Uptime %lu s", (unsigned long)(millis() / 1000));
      snprintf(lines[2], sizeof lines[2], "%s", railName(current.rail));
      break;
    case Page::wifi:
      snprintf(lines[0], sizeof lines[0], "%s", net.ssid[0] ? net.ssid : "No network saved");
      if (net.state == NetworkState::online) {
        snprintf(lines[1], sizeof lines[1], "%s", IPAddress(net.ip).toString().c_str());
        snprintf(lines[2], sizeof lines[2], "%ld dBm  HA %s", (long)net.rssi, ha::connected() ? "on" : "off");
      } else snprintf(lines[1], sizeof lines[1], "Wi-Fi offline");
      break;
    case Page::power:
      if (current.power.voltageValid) snprintf(lines[0], sizeof lines[0], "%.2f V", current.power.volts);
      else snprintf(lines[0], sizeof lines[0], "Voltage unavailable");
      if (current.power.currentValid) snprintf(lines[1], sizeof lines[1], "%.2f A  %.2f W", current.power.amps, current.power.watts);
      else snprintf(lines[1], sizeof lines[1], "Current unavailable");
      snprintf(lines[2], sizeof lines[2], "%s", railName(current.rail));
      break;
    case Page::modules:
      snprintf(lines[0], sizeof lines[0], "%u found", modules.found);
      snprintf(lines[1], sizeof lines[1], "%u faulted", modules.faulted);
      break;
    case Page::flaps:
      snprintf(lines[0], sizeof lines[0], "%u of %u homed", modules.homed, modules.found);
      break;
    case Page::test:
      snprintf(lines[0], sizeof lines[0], "One cycle of flaps");
      break;
    case Page::identify:
      if (modules.selected) {
        snprintf(lines[0], sizeof lines[0], "Module %u", modules.selected);
        if (modules.row) snprintf(lines[1], sizeof lines[1], "Row %u", modules.row);
      } else snprintf(lines[0], sizeof lines[0], "No modules found");
      snprintf(lines[2], sizeof lines[2], "Hold NEXT to leave");
      break;
    case Page::reset:
      snprintf(lines[0], sizeof lines[0], "Clear Wi-Fi settings");
      break;
    default: break;
  }
  const char *hints[] = {"DO: clear message", "Hold DO 5 s: setup", "DO: stop all", "DO: scan", "DO: home all",
                         "DO: cycle / stop", "DO: move one flap", "Hold DO 10 s: reset"};
  const char *footer = feedback[0] ? feedback : hints[unsigned(page)];
  oled.firstPage();
  do {
    textLine(oled, 0, titles[unsigned(page)]);
    for (uint8_t i = 0; i < 3; ++i) textLine(oled, i + 1, lines[i]);
    textLine(oled, 4, footer);
  } while (oled.nextPage());
}

void run(void *) {
  Wire.begin(hardware.i2cSda, hardware.i2cScl, 100000);
  Wire.setTimeOut(15);
  if (hardware.setupNext >= 0) pinMode(hardware.setupNext, INPUT_PULLUP);
  if (hardware.panelDo >= 0) pinMode(hardware.panelDo, INPUT_PULLUP);
  if (hardware.inaAlert >= 0) pinMode(hardware.inaAlert, INPUT_PULLUP);
  if (hardware.panelLed1 >= 0) aliveLed = ledcAttach(hardware.panelLed1, 1000, 8);
  if (hardware.panelLed2 >= 0) networkLed = ledcAttach(hardware.panelLed2, 1000, 8);
  if (hardware.fanPwm >= 0) fanPwm = ledcAttach(hardware.fanPwm, 25000, 8);

  Snapshot current;
  uint32_t powerAt = millis() - SAMPLE_MS, panelAt = millis() - PANEL_MS, tempAt = millis() - 1000;
  U8G2 *oled = nullptr;
  uint8_t selectedOled = 0;
  for (;;) {
    Settings settings;
    {
      std::lock_guard<std::mutex> guard(lock);
      settings = profile;
    }
    const auto now = millis();
    if (now - powerAt >= SAMPLE_MS || (alertArmed && digitalRead(hardware.inaAlert) == LOW)) {
      powerAt = now;
      samplePower(settings, current, now);
      if ((current.rail == RailState::off || current.rail == RailState::settling) && current.fan) {
        current.fan = 0;
        if (fanPwm) ledcWrite(hardware.fanPwm, 0);
      }
    }
    if (now - tempAt >= 1000) {
      tempAt = now;
      sampleTemperature(settings, current);
      storeSnapshot(current, settings.shunt);
    }
    if (now - panelAt >= PANEL_MS) {
      panelAt = now;
      if (selectedOled != settings.oled) {
        if (oled) oled->setPowerSave(1);
        oled = nullptr;
        selectedOled = settings.oled;
      }
      if (!oled && selectedOled && probe(OLED)) {
        oled = selectedOled == 1 ? static_cast<U8G2 *>(&ssd1306) : static_cast<U8G2 *>(&sh1106);
        oled->setI2CAddress(OLED << 1);
        oled->setBusClock(100000);
        oled->begin();
        oled->setFont(u8g2_font_5x8_tf);
      }
      if (aliveLed) ledcWrite(hardware.panelLed1, settings.panelLed);
      const bool networkPulse = network::up() && (ha::connected() || now % 1000 < 500);
      if (networkLed) ledcWrite(hardware.panelLed2, networkPulse ? settings.panelLed : 0);
      if (oled) drawPanel(*oled, current);
    }
    if (oled && hardware.setupNext >= 0 && hardware.panelDo >= 0) {
      const auto action = panel.update(millis(), digitalRead(hardware.setupNext) == LOW, digitalRead(hardware.panelDo) == LOW);
      if (action != Action::none) {
        message("");
        if (xQueueSend(actions, &action, 0) != pdTRUE) message("Panel busy");
      }
    }
    vTaskDelay(pdMS_TO_TICKS(10));
  }
}
#endif

}  // namespace

void applyMotorLimit() { setStartBudget(motorLimit ? motorBudget.budgetMa : 0, motorBudget.boardMa); }

// Its own key: the settings above are read as one block, which a new field would invalidate.
bool storeMotorLimit(bool on) {
  if (on == motorLimit) return true;
  Preferences nvs;
  if (!nvs.begin("sfboard") || nvs.putBool("motorlimit", on) != sizeof(uint8_t)) return false;
  motorLimit = on;
  applyMotorLimit();
  return true;
}

const char *railName(RailState state) {
  switch (state) {
    case RailState::off: return "Display off";
    case RailState::settling: return "Power settling";
    case RailState::on: return "Display on";
    default: return "Rail unavailable";
  }
}

bool begin(const Pins &pins) {
#if CONFIG_IDF_TARGET_ESP32S3
  const bool unknown = boardId().board == Board::unknown;
  if (!unknown && pins.modulePower < 0 && (pins.i2cSda < 0 || pins.i2cScl < 0)) return true;
  hardware = pins;
  Preferences nvs;
  if (nvs.begin("sfboard", true) && nvs.getBytesLength("settings") == sizeof profile)
    nvs.getBytes("settings", &profile, sizeof profile);
  statusDuty.store(profile.statusLed);
#ifdef SFCTL_START_BUDGET_MA
  motorBudget = {SFCTL_START_BUDGET_MA, DIRECT_BUDGET.boardMa};   // bench tests of the limit on any board
#else
  if (boardId().board == Board::direct) motorBudget = DIRECT_BUDGET;
  if (boardId().board == Board::mini) motorBudget = MINI_BUDGET;
#endif
  motorLimit = nvs.getBool("motorlimit", true);
  applyMotorLimit();
  if (unknown) {
    supported = true;
    readings.rail = RailState::off;
    readings.fault = PowerFault::unknownBoard;
    setBusPower(false);
    Console.println("\n*** WARNING ***");
    printBoard();
    Console.println("The modules stay without power and the bus stays off. Check the ID resistors on GPIO3 (and GPIO11 on "
                    "controller-mini).\n");
    return true;
  }
  if (pins.modulePower >= 0) {
    supported = true;
    readings.hasSwitch = true;
    readings.rail = RailState::off;
    return beginModulePower(pins, publish);
  }
  panelBoard = true;
  actions = xQueueCreate(4, sizeof(Action));
  if (!actions) return false;
  supported = true;
  setBusPower(false);  // first voltage sample, or an absent monitor, releases the startup gate
  if (xTaskCreate(run, "sfboard", 4096, nullptr, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  setBusPower(true);
  vQueueDelete(actions);
  actions = nullptr;
  supported = false;
  return false;
#else
  (void)pins;
  return true;
#endif
}

Snapshot snapshot() {
  std::lock_guard<std::mutex> guard(lock);
  return readings;
}

void status(JsonObject output) {
  const auto current = snapshot();
  output["supported"] = supported;
  output["rail"] = railName(current.rail);
  output["alert"] = current.alert;
  if (current.power.voltageValid) output["voltage"] = current.power.volts;
  else output["voltage"] = nullptr;
  if (current.power.currentValid) {
    output["current"] = current.power.amps;
    output["power"] = current.power.watts;
  } else {
    output["current"] = nullptr;
    output["power"] = nullptr;
  }
  if (current.temperatureValid) output["temperature"] = current.temperatureCentiC / 100.0;
  else output["temperature"] = nullptr;
  output["fan"] = current.fan;
#if CONFIG_IDF_TARGET_ESP32S3
  output["board"] = boardName(boardId().board);
#endif
  if (motorBudget.budgetMa) {
    std::lock_guard<std::mutex> guard(lock);
    output["motorLimit"] = motorLimit;
  }
  if (current.hasSwitch) output["moduleSwitch"] = current.switchState;
  if (current.moduleValid) output["moduleVoltage"] = current.moduleVolts;
  if (current.fault != PowerFault::none) output["fault"] = faultText(current.fault);
}

const char *modulePower(PowerCommand command) {
  const auto current = snapshot();
  if (current.fault == PowerFault::unknownBoard) return faultText(current.fault);
  if (!current.hasSwitch) return "This controller board has no module power switch";
#if CONFIG_IDF_TARGET_ESP32S3
  requestModulePower(command);
#else
  (void)command;
#endif
  return nullptr;
}

void printBoard() {
#if CONFIG_IDF_TARGET_ESP32S3
  const auto &id = boardId();
  Console.printf("Board %s (GPIO3 reads %d mV%s)\n", boardName(id.board), id.millivolts,
                 !inMiniBand(std::max(0, id.millivolts)) ? "" : id.miniPin ? ", GPIO11 high" : ", GPIO11 low");
#endif
  if (motorBudget.budgetMa) printMotorLimit();
  const auto current = snapshot();
  if (!current.hasSwitch) return;
  Console.printf("Module power %s, supply %.1f V, modules %.1f V", current.switchState, current.power.volts,
                 current.moduleVolts);
  if (current.power.currentValid) Console.printf(", %.2f A", current.power.amps);
  Console.println();
  if (current.fault != PowerFault::none) Console.printf("%s\n", faultText(current.fault));
}

const char *setMotorLimit(bool on) {
  if (!motorBudget.budgetMa) return "This controller board doesn't limit motor starts";
  std::lock_guard<std::mutex> guard(lock);
  return storeMotorLimit(on) ? nullptr : "Could not store the setting";
}

void printMotorLimit() {
  if (!motorBudget.budgetMa) { Console.println("This controller board doesn't limit motor starts"); return; }
  std::lock_guard<std::mutex> guard(lock);
  if (motorLimit) Console.printf("Motor current limit on: %.1f A for the whole board\n", motorBudget.budgetMa / 1000.0f);
  else Console.println("Motor current limit off");
}

void settings(JsonObject output) {
  std::lock_guard<std::mutex> guard(lock);
  output["supported"] = supported;
  output["statusLed"] = profile.statusLed;
  output["panel"] = panelBoard;
  if (motorBudget.budgetMa) output["motorLimit"] = motorLimit;
  if (!panelBoard) return;
  output["shuntMicroOhms"] = profile.shunt;
  output["oled"] = profile.oled;
  output["fan"] = profile.fan;
  output["panelLed"] = profile.panelLed;
}

bool configure(JsonObjectConst input) {
  if (!supported || !input["statusLed"].is<uint8_t>()) return false;
  if (panelBoard && (!input["shuntMicroOhms"].is<uint32_t>() || input["shuntMicroOhms"].as<uint32_t>() > 1000000 ||
      !input["oled"].is<uint8_t>() || input["oled"].as<uint8_t>() > 2 || !input["fan"].is<bool>() ||
      !input["panelLed"].is<uint8_t>())) return false;
  const auto limit = input["motorLimit"];
  if (!limit.isNull() && (!motorBudget.budgetMa || !limit.is<bool>())) return false;
  std::lock_guard<std::mutex> guard(lock);
  Settings next = profile;
  next.statusLed = input["statusLed"];
  if (panelBoard) {
    next.shunt = input["shuntMicroOhms"];
    next.oled = input["oled"];
    next.panelLed = input["panelLed"];
    next.fan = input["fan"];
  }
  // All or nothing: the limit goes back if the other settings can't be stored.
  const bool oldLimit = motorLimit;
  if (!limit.isNull() && !storeMotorLimit(limit.as<bool>())) return false;
  Preferences nvs;
  if (!nvs.begin("sfboard") || nvs.putBytes("settings", &next, sizeof next) != sizeof next) {
    storeMotorLimit(oldLimit);
    return false;
  }
  if (profile.shunt != next.shunt) readings.power.currentValid = false;
  profile = next;
  statusDuty.store(next.statusLed);
  return true;
}

uint8_t statusLedDuty() { return statusDuty.load(); }

Action nextAction() {
  Action result = Action::none;
  if (actions) xQueueReceive(actions, &result, 0);
  return result;
}

void publishModules(const Modules &modules) {
  if (!supported) return;
  std::lock_guard<std::mutex> guard(lock);
  moduleSummary = modules;
}

void message(const char *text) {
  if (!supported) return;
  std::lock_guard<std::mutex> guard(lock);
  strlcpy(lastMessage, text, sizeof lastMessage);
}

}  // namespace sfctl::carrier
