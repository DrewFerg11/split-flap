#include "runtime.h"
#include "console_io.h"
#include "module_fw.h"
#include "board_services.h"
#include "ota.h"
#include "web.h"

#include <LittleFS.h>
#include <freertos/task.h>

namespace sfctl {

bool startConsole(Runtime &runtime);
#ifdef SFCTL_PROFILE_LOOP
void consoleLoopUs(uint32_t elapsed);
#endif

bool Runtime::begin(App *app, HardwareSerial &bus, Pins pins) {
  const bool networkStarted = network::begin(pins);
  Console.begin(115200);
#if ARDUINO_USB_CDC_ON_BOOT
  while (!Serial && millis() < 3000) delay(10);
#endif
  if (!networkStarted) Console.println("could not start the network task");
  if (!carrier::begin(pins)) Console.println("could not start the board services task");
  if (!sfctl::begin(bus, pins)) {
    Console.println("could not start the bus worker");
    ota::begin(false);
    return false;
  }
  displayProducer = xTaskGetCurrentTaskHandle();
  application = app;
  loadBoard();
  ha::addControllerEntities(*this);
  if (application) application->begin(*this);
  if (!ha::begin(application ? application->name() : "Controller")) Console.println("could not start the MQTT task");
  if (!startConsole(*this)) { ota::begin(false); return false; }
  if (!ota::begin(true)) Console.println("could not start the firmware update task");
  if (!web::begin(application)) Console.println("could not initialize the web UI");
  modulefw::begin();                             // after web::begin, which mounts LittleFS
  return true;
}

void Runtime::loadBoard() {
  if (!LittleFS.begin(false)) return;
  File file = LittleFS.open("/board.json", "r");
  if (!file) return;
  JsonDocument json;
  const auto error = deserializeJson(json, file);
  const char *why = error ? error.c_str() : model.load(json.as<JsonVariantConst>(), MAX_ADDR);
  if (why) Console.printf("board.json: %s\n", why);
}

uint16_t Runtime::rowForAddress(uint8_t address) const {
  const auto *entry = module(address);
  return model.rowForAddress(address, entry && entry->hasUid ? moduleUid(entry->ping.uid) : ModuleUid{});
}

CellError Runtime::setCell(uint16_t row, uint16_t column, const std::string &item) {
  if (xTaskGetCurrentTaskHandle() != displayProducer) return CellError::wrongTask;
  return model.setCell({row, column}, item);
}

std::vector<CellError> Runtime::setRow(uint16_t row, const std::vector<std::string> &items) {
  std::vector<CellError> result;
  result.reserve(items.size());
  for (size_t i = 0; i < items.size(); i++) {
    result.push_back(i < UINT16_MAX ? setCell(row, uint16_t(i + 1), items[i]) : CellError::missingCell);
  }
  return result;
}

bool Runtime::busy() const {
  return phase.load(std::memory_order_acquire) != Phase::idle;
}

bool Runtime::commit() {
  if (xTaskGetCurrentTaskHandle() != displayProducer || busy() || !busPowered() || powerRecovery.load()) return false;
  count = model.takePlan(plan);
  next = completed = failed = 0;
  for (size_t i = 0; i < count; i++) progress[i] = {0, MovePhase::ready};
  // The producer owns the plan while idle. The console owns it from queued through done.
  phase.store(Phase::queued, std::memory_order_release);
  return true;
}

bool Runtime::openAppSettings(Preferences &settings, bool readOnly) const {
  if (!application || !application->name()) return false;
  std::string name = "app-" + std::string(application->name());
  if (name.size() == 4 || name.size() > 15) return false;
  return settings.begin(name.c_str(), readOnly);
}

bool Runtime::networkUp() const { return network::up(); }
ClockReading Runtime::clock() const { return network::clock(); }

void Runtime::loop() {
#ifdef SFCTL_PROFILE_LOOP
  const uint32_t started = micros();
#endif
  if (phase.load(std::memory_order_acquire) == Phase::done) {
    // Mark idle after the callback so a new commit can't overwrite the result it is reading.
    if (application) application->onCommitDone({failures, failed});
    phase.store(Phase::idle, std::memory_order_release);
  }
  const uint32_t now = millis();
  network::tickLed(now, busRecentlyUp(now));
  ha::serviceDisplay(*this);
  if (application && busPowered() && !powerRecovery.load() && !automaticUpdatesPaused()) application->loop();
  vTaskDelay(1);
#ifdef SFCTL_PROFILE_LOOP
  consoleLoopUs(micros() - started);
#endif
}

void Runtime::finish(size_t index, MoveError error) {
  progress[index].phase = MovePhase::finished;
  completed++;
  if (error != MoveError::none) failures[failed++] = {plan[index].cell, error};
}

bool Runtime::dispatch(size_t index) {
  using namespace sfbus;
  DisplayMove &move = plan[index];
  if (!canStart(move.uid != ModuleUid{} ? addressForUid(move.uid) : move.address, C_FLAP)) return false;
  if (move.uid != ModuleUid{}) {
    move.address = addressForUid(move.uid);
    sfbus::Ping identity{};
    if (!move.address || !ping(move.address, identity) || moduleUid(identity.uid) != move.uid) {
      finish(index, MoveError::noReply);
      return true;
    }
  }
  Status status{};
  if (!getStatus(move.address, status)) { finish(index, MoveError::noReply); return true; }
  const auto *target = module(move.address);
  if (move.uid == ModuleUid{} && target && target->hasUid && model.hasUid(moduleUid(target->ping.uid))) {
    finish(index, MoveError::noReply);
    return true;
  }
  if (!settingsReady(move.address)) { finish(index, MoveError::settingsPending); return true; }
  if (!(status.flags & F_HOMED)) { finish(index, MoveError::notHomed); return true; }
  if (status.mode == M_IDLE && showsFlap(status, move)) { finish(index, MoveError::none); return true; }
  const Start start = startMotor(move.address, C_FLAP, status, &move.flap, 1);
  if (start == Start::waiting) { cancelStarts(); return false; }
  const bool acknowledged = start == Start::sent;
  // The command reply acknowledges receipt. Classify completion from a later idle poll.
  progress[index] = {millis(), acknowledged ? MovePhase::moving : MovePhase::unconfirmed};
  trackMotion(move.address);
  return true;
}

void Runtime::serviceCommit(uint32_t now, uint8_t address, const sfbus::Status &status, bool consoleBusy) {
  const Phase current = phase.load(std::memory_order_acquire);
  if (current != Phase::active && current != Phase::queued) return;
  phase.store(Phase::active, std::memory_order_relaxed);
  for (size_t i = 0; i < next; i++) {
    const auto move = progress[i].phase;
    if (move != MovePhase::moving && move != MovePhase::unconfirmed) continue;
    if (plan[i].address == address && status.mode == sfbus::M_IDLE) {
      finish(i, finishedMove(status, plan[i], move != MovePhase::unconfirmed));
    } else if (now - progress[i].sentAt >= 30000) {
      finish(i, move == MovePhase::unconfirmed ? MoveError::noReply : MoveError::timedOut);
    }
  }
  if (next < count && !consoleBusy && !startsWaiting() && dispatch(next)) next++;
  if (completed == count) phase.store(Phase::done, std::memory_order_release);
}

void Runtime::cancelCommit() {
  const Phase current = phase.load(std::memory_order_acquire);
  if (current != Phase::active && current != Phase::queued) return;
  for (size_t i = 0; i < count; i++) {
    if (progress[i].phase != MovePhase::finished) finish(i, MoveError::interrupted);
  }
  phase.store(Phase::done, std::memory_order_release);
}

}  // namespace sfctl
