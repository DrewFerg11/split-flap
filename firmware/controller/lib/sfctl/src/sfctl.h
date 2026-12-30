// sfctl: the controller library. Drives split-flap modules over the RS-485 bus (sfbus): requests and
// replies, which modules are present, each module's settings kept on the ESP32 and re-sent after it
// resets, calibration. Every controller build links it: the serial console (src/console.cpp) and,
// later, each application.
//
// Procedure messages go through the log hook, which prints to Serial by default.
#pragma once
#include <Arduino.h>
#include "sfbus.h"
#include "module_uid.h"

namespace sfctl {

#ifndef SFCTL_MAX_ADDR
#define SFCTL_MAX_ADDR 64
#endif
static_assert(SFCTL_MAX_ADDR >= 1 && SFCTL_MAX_ADDR <= sfbus::ADDR_MAX, "Invalid controller address limit");
const uint8_t MAX_ADDR = SFCTL_MAX_ADDR;
const uint32_t REPLY_MS = 25;     // wait this long for a reply before a retry

// de: the transceiver's DE+RE pin (unused with the bridge board).
// enumHead: drives the first module's ENUM_IN (pin 5 of the row's plug) for enumerate(); -1 = not wired,
// tie that pin to 3.3 V yourself.
struct Pins {
  Pins() = default;
  Pins(int rx, int tx, int de, int enumHead) : rx(rx), tx(tx), de(de), enumHead(enumHead) {}

  int rx, tx, de, enumHead;
  // controller-rail peripherals. -1 on bench boards without these connections.
  int statusLed = -1;
  bool statusLedActiveLow = false;
  int setupNext = -1;
  int panelDo = -1;
  int i2cSda = -1;
  int i2cScl = -1;
  int inaAlert = -1;
  int panelLed1 = -1;
  int panelLed2 = -1;
  int fanPwm = -1;
  // controller-direct and controller-mini: the module power switch and what watches it.
  int modulePower = -1;    // output, high = on. Never read back or pulled up
  int moduleSense = -1;    // ADC: the switched 12 V
  int tripSense = -1;      // ADC, direct: high while the over-current latch holds the switch off
  int inputSense = -1;     // ADC, mini: the 12 V supply
  int moduleCurrent = -1;  // ADC, mini: the eFuse's current monitor. Never an output or pulled
};

// Bus defaults for this chip. On the S3 it reads the board's ID (first call only, before any pin is set up) and adds
// that board's peripherals.
Pins defaultPins();
HardwareSerial &defaultBus();

// Starts the UART worker and loads the saved settings from flash.
bool begin(HardwareSerial &bus = defaultBus(), Pins pins = defaultPins());
#ifdef SFCTL_COOPERATIVE
// Run one queued job on the calling thread. Blocking APIs service their own
// requests; call this from the bench loop for posted asynchronous work.
// Callbacks run in bus-worker context. Request callbacks can post follow-up
// work with postRequest(); blocking requests require an exclusive bus job.
bool serviceBus();
#endif

using LogFn = void (*)(const char *fmt, ...);
void setLog(LogFn fn);

// ---- bus
// Enqueues a copy of the payload without waiting. False means the request wasn't queued.
// Jobs queued during enumeration wait until it releases the bus.
// Completion runs on the UART worker. Copy any reply needed after the callback returns.
// A completion callback must use postRequest() for follow-up requests.
using ReplyFn = void (*)(void *context, bool ok, const sfbus::Frame &reply);
bool postRequest(uint8_t addr, uint8_t cmd, const void *p, uint8_t n, int tries,
                 ReplyFn callback, void *context);

// Blocking adapter for the console task. A broadcast is sent once without a reply.
// Call the synchronous APIs from the console task only.
bool request(uint8_t addr, uint8_t cmd, sfbus::Frame &out, const void *p = nullptr, uint8_t n = 0, int tries = 2);
bool busRecentlyUp(uint32_t now);
void setBusPower(bool powered);
void setBusPowerAlert(int pin);
bool busPowered();
uint32_t busPowerGeneration();
bool busWorkerReady();             // UART worker completed initialization
uint32_t timeouts();              // request attempts that got no reply
void clearTimeouts();

// ---- modules
uint8_t addressForUid(const ModuleUid &uid);
bool known(uint8_t addr);         // answered since the last scan
struct Module {
  sfbus::Status status{};
  sfbus::Ping ping{};
  uint32_t lastSeen = 0;
  bool known = false;
  bool hasStatus = false;
  bool hasUid = false;
  bool moving = false;
  bool waiting = false;      // its motor start waits for others to finish (setStartBudget)
  int16_t enumPosition = -1;
};
const Module *module(uint8_t addr);   // owned by the console/runtime task
void trackMotion(uint8_t addr);
// Polls at most one due module, 0 for no status update. Also starts the next waiting motor that fits; a waiting
// module's status isn't reported, so its last move can't pass for the one it hasn't started.
uint8_t pollStatus(sfbus::Status &s);
bool ping(uint8_t addr, sfbus::Ping &p, int tries = 2);
// Pings 1..maxAddr (at most MAX_ADDR); calls found() for each module that answers, then re-sends its saved settings if it
// has reset. Returns how many answered.
int scan(int maxAddr, void (*found)(uint8_t addr, const sfbus::Ping &p) = nullptr);
// Auto-addressing (sfbus.h): unplaces every module, raises the ENUM head, then places the modules one at a
// time in chain order, giving them addresses 1, 2, 3... Rows that start together are placed side by side:
// position is the module's place in its row (0 = next to the plug). Returns how many were placed, each
// reported to found(), and re-sends the settings stored for its address. If a position can't be finished
// (repeated clashes, a module that won't take its address) it stops there rather than misplace anyone.
using FoundFn = void (*)(uint8_t addr, int position, const sfbus::Ping &p);
int enumerate(FoundFn found = nullptr);
// One discover round that unplaces nobody: how many modules are waiting for an address (plugged in or reset
// since the last enumeration, with ENUM_IN high). Nonzero means enumerate() would find more modules.
int probeUnplaced();
// Console task: place every module (enumerate) and home the ones that report not homed. Returns how many
// were placed. The web UI's Find modules and the hot-plug check use it.
int placeModules();
// Console task: the flap cycle (web UI and API). startCycle() homes every module, pauses the app, then steps
// all modules by 'step' flaps, 'intervalMs' after each step ends, until stopCycle(), Stop all or a module
// stopping short. Every drum must have the same number of flaps, more than 'step'. The first step waits until
// every module has homed; a failed home ends the cycle. Returns why it couldn't start, or nullptr.
const char *startCycle(int step, uint32_t intervalMs);
bool stopCycle();   // false when the stop command couldn't be sent
bool cycling();     // safe from any task

// Status (or any command answered by a Status). A module reporting F_FRESH has reset to its compiled
// defaults: its saved settings are pushed back and the status re-read.
bool getStatus(uint8_t addr, sfbus::Status &s, uint8_t cmd = sfbus::C_STATUS, const void *p = nullptr, uint8_t n = 0);
bool settingsReady(uint8_t addr);  // no saved-settings push is pending
bool getCfg(uint8_t addr, int32_t *out);          // out[sfbus::K_COUNT]
bool setKey(uint8_t addr, uint8_t key, int32_t value);

// ---- motor starts
// Every command that starts a motor goes through here (console task). While the motors' estimated current stays within
// the budget the command is sent at once, a broadcast as one frame. Otherwise the modules that don't fit wait, and
// pollStatus() starts them as others finish. C_STOP drops the waiting ones. Payload: at most 4 bytes.
enum class Start : uint8_t { sent, waiting, failed };
Start startMotor(uint8_t addr, uint8_t cmd, sfbus::Status &reply, const void *p = nullptr, uint8_t n = 0);
void setStartBudget(uint32_t budgetMa, uint32_t boardMa);   // any task. The whole board; 0 = no limit
bool canStart(uint8_t addr, uint8_t cmd);   // it would be sent at once
bool startsWaiting();
void cancelStarts();
uint8_t takeFailedStart();                  // a waiting module that didn't take its command, 0 for none

// ---- settings kept on the ESP32 (flash), one set per address
bool hasSaved(uint8_t addr);
bool getSaved(uint8_t addr, int32_t *out);
bool storeSettings(uint8_t addr, const int32_t *v);   // false if the flash write failed
bool autoSave(uint8_t addr);      // read the module's settings and store them
bool forget(uint8_t addr);         // false if the flash delete failed
bool restoreIfReset(uint8_t addr);   // broadcast = every known module; false while a push is still pending

// ---- procedures
// Calibration advances one home or status check at a time on the console task.
void calibrate(uint8_t addr, int revs);
bool calibrating();
void serviceCalibration(bool abort);
// "The drum shows flap n now": shifts foff so this position is flap n, then stores the settings.
void markHere(uint8_t addr, int n);

}  // namespace sfctl
