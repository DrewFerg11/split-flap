#pragma once

#include <Preferences.h>
#include <atomic>
#include <freertos/task.h>
#include "display_commit.h"
#include "sfctl.h"
#include "sfctl_network.h"
#include "ha.h"

namespace sfctl {

class Runtime;

struct MoveFailure {
  CellPosition cell;
  MoveError error;
};

struct CommitResult {
  const MoveFailure *failed;
  size_t count;
  bool ok() const { return count == 0; }
};

class App {
 public:
  virtual ~App() = default;
  virtual const char *name() const = 0;
  virtual const char *title() const { return name(); }   // shown on the web UI ("Premier League")
  virtual void begin(Runtime &runtime) = 0;
  virtual void loop() = 0;
  virtual void onCommitDone(const CommitResult &) {}
  virtual bool hasWebSettings() const { return false; }
  virtual const char *webMode() const { return ""; }
  // The app's own board.json (static JSON text), offered on the Layout page after the app is installed.
  virtual const char *starterBoard() const { return nullptr; }
  // Called on the console task. 'settings' is the app settings section; other routes live under /api/app/.
  virtual bool webRequest(const char *, bool, JsonObjectConst, JsonObject) { return false; }
};

// The application calls these methods from setup() and loop(). Console task hooks are internal.
class Runtime {
 public:
  bool begin(App *app = nullptr, HardwareSerial &bus = defaultBus(), Pins pins = defaultPins());
  void loop();
  bool networkUp() const;
  ClockReading clock() const;
  uint16_t rows() const { return model.rows(); }
  uint16_t rowForAddress(uint8_t address) const;
  uint16_t columns() const { return model.columns(); }

  // Stage and commit from the Arduino task that called begin(), as App::loop() does.
  CellError setCell(uint16_t row, uint16_t column, const std::string &item);
  std::vector<CellError> setRow(uint16_t row, const std::vector<std::string> &items);
  bool commit();                      // false while a previous commit is running; staged cells stay pending
  bool busy() const;
  ha::Entities &ha() { return entities; }
  void pauseAutomaticUpdates(bool pause) { paused.store(pause); }
  bool automaticUpdatesPaused() const { return paused.load(); }
  bool openAppSettings(Preferences &settings, bool readOnly = false) const;  // use from setup()

 private:
  friend void runConsole(void *);

  enum class Phase : uint8_t { idle, queued, active, done };
  enum class MovePhase : uint8_t { ready, moving, unconfirmed, finished };
  struct Progress { uint32_t sentAt; MovePhase phase; };

  void loadBoard();
  void serviceCommit(uint32_t now, uint8_t address, const sfbus::Status &status, bool consoleBusy);
  void cancelCommit();
  void finish(size_t index, MoveError error);
  bool dispatch(size_t index);   // false: its motor has to wait, try again

  TaskHandle_t displayProducer = nullptr;
  ha::Entities entities;
  std::atomic<bool> paused{false};
  std::atomic<bool> powerRecovery{false};
  App *application = nullptr;
  DisplayModel model;
  DisplayMove plan[MAX_ADDR];
  Progress progress[MAX_ADDR];
  MoveFailure failures[MAX_ADDR];
  size_t count = 0, next = 0, completed = 0, failed = 0;
  std::atomic<Phase> phase{Phase::idle};
};

}  // namespace sfctl
