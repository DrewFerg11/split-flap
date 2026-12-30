#include "sfctl.h"
#include "console_io.h"
#include <Preferences.h>
#include <stdarg.h>
#include <atomic>
#ifdef SFCTL_COOPERATIVE
#include <deque>
#else
#include <freertos/queue.h>
#include <freertos/semphr.h>
#include <freertos/task.h>
#include "board_io.h"
#endif
#include "calib.h"
#include "module_update_bus.h"
#include "board_policy.h"
#include "board_profile.h"
#include "runtime_timing.h"
#include "start_limit.h"

using namespace sfbus;

namespace sfctl {

// Flash namespace for the stored settings. "ltmhost" is the name the bench controller used before
// the migration; keeping it keeps every module's stored settings across the update.
static const char *NVS_NS = "ltmhost";

static HardwareSerial *Bus = nullptr;
static Pins           pins;
static Parser         parser;
static Module         modules[MAX_ADDR + 1];
static StatusSchedule<MAX_ADDR> statusSchedule;
static int32_t        saved[MAX_ADDR + 1][K_COUNT];
static bool           savedValid[MAX_ADDR + 1];
static bool           pushPending[MAX_ADDR + 1];   // reset seen, stored settings not fully pushed yet

struct WaitingStart {
  uint8_t cmd = 0, len = 0, tries = 0;
  bool failed = false;
  uint8_t payload[4]{};
};
static StartLimit<MAX_ADDR> startLimit;               // console task, like modules[]
static WaitingStart         waitingStart[MAX_ADDR + 1];
static std::atomic<uint32_t> startBudget{0}, startBoard{0};
static std::atomic<uint32_t> timeoutCount{0};
static std::atomic<uint32_t> lastBusReply{0};

struct BusJob {
  uint8_t addr, cmd, len;
  int tries;
  uint8_t payload[MAX_PAYLOAD];
  ReplyFn callback;
  void *context;
  void (*exclusive)(void *context, bool allowed);
  uint32_t generation;
};

static constexpr unsigned BUS_QUEUE_DEPTH = 8;
#ifdef SFCTL_COOPERATIVE
static std::deque<BusJob> jobs;
static bool inBusWorker = false;
using BusWait = bool;
static constexpr BusWait NO_WAIT = false, WAIT = true;
static bool onBusTask() { return inBusWorker; }
static bool queueReady() { return Bus != nullptr; }
static void busDelay(uint32_t ms) { delay(ms); }
#else
static QueueHandle_t jobs = nullptr;
static TaskHandle_t busTask = nullptr;
using BusWait = TickType_t;
static constexpr BusWait NO_WAIT = 0, WAIT = portMAX_DELAY;
static bool onBusTask() { return xTaskGetCurrentTaskHandle() == busTask; }
static bool queueReady() { return jobs != nullptr; }
static void busDelay(uint32_t ms) { vTaskDelay(pdMS_TO_TICKS(ms)); }
#endif
static std::atomic<bool> busInitialized{false};
// Low bit marks a disabled bus. Every transition invalidates queued work.
static std::atomic<uint32_t> busPower{0};
static std::atomic<int> powerAlertPin{-1};
static bool busExclusive = false;   // accessed only on the UART worker

static void initializeBus();
#ifndef SFCTL_COOPERATIVE
static void runBus(void *);
#endif
static bool requestOnBus(uint8_t addr, uint8_t cmd, Frame &out, const void *p, uint8_t n, int tries,
                         uint32_t replyMs = REPLY_MS);

static void serialLog(const char *fmt, ...) {
  char buf[256];
  va_list ap;
  va_start(ap, fmt);
  vsnprintf(buf, sizeof buf, fmt, ap);
  va_end(ap);
  Console.print(buf);
}
static LogFn   say = serialLog;

void setLog(LogFn fn) { say = fn ? fn : serialLog; }

Pins defaultPins() {
#if CONFIG_IDF_TARGET_ESP32
  return {16, 17, 4, 18};
#else
  Pins p{5, 6, 4, 7};
#if CONFIG_IDF_TARGET_ESP32S3
  p.statusLed = 15;
#ifdef SFCTL_COOPERATIVE
  const auto board = carrier::Board::rail;
#else
  const auto board = carrier::boardId().board;
#endif
  switch (board) {
    case carrier::Board::rail:
      p.setupNext = 16;
      p.panelDo = 18;
      p.i2cSda = 8;
      p.i2cScl = 9;
      p.inaAlert = 17;
      p.panelLed1 = 1;
      p.panelLed2 = 14;
      p.fanPwm = 42;
      break;
    case carrier::Board::direct:
      p.setupNext = 0;
      p.modulePower = 2;
      p.moduleSense = 1;
      p.tripSense = 10;
      p.i2cSda = 8;
      p.i2cScl = 9;
      break;
    case carrier::Board::mini:
      p.setupNext = 0;
      p.modulePower = 2;
      p.moduleSense = 1;
      p.inputSense = 10;
      p.moduleCurrent = 8;
      break;
    default: break;   // not recognised: touch nothing that could switch power
  }
#elif CONFIG_IDF_TARGET_ESP32C3
  p.statusLed = 8;
  p.statusLedActiveLow = true;
#endif
  return p;
#endif
}

HardwareSerial &defaultBus() {
#if CONFIG_IDF_TARGET_ESP32
  return Serial2;
#else
  return Serial1;
#endif
}

static void key(char *k, size_t n, unsigned addr) { snprintf(k, n, "n%u", addr); }

static bool openUidSettings(Preferences &storage, uint8_t addr, bool readOnly, UidStorageKey &name) {
  if (!modules[addr].hasUid) return false;
  const auto uid = moduleUid(modules[addr].ping.uid);
  if (uid == ModuleUid{}) return false;
  name = UidStorageKey(uid);
  return storage.begin(name.space, readOnly);
}

static bool readUidSettings(uint8_t addr) {
  Preferences storage;
  UidStorageKey name({});
  return openUidSettings(storage, addr, true, name) &&
         storage.getBytesLength(name.key) == sizeof saved[addr] &&
         storage.getBytes(name.key, saved[addr], sizeof saved[addr]) == sizeof saved[addr];
}

static bool migrateSettings(uint8_t addr) {
  Preferences legacy;
  char oldKey[8], binding[8];
  key(oldKey, sizeof oldKey, addr);
  snprintf(binding, sizeof binding, "b%u", addr);
  if (!legacy.begin(NVS_NS, true) || legacy.getBytesLength(oldKey) != sizeof saved[addr]) return false;
  const auto uid = moduleUid(modules[addr].ping.uid);
  ModuleUid previous{};
  const auto bindingSize = legacy.getBytesLength(binding);
  if (bindingSize && (bindingSize != sizeof previous ||
      legacy.getBytes(binding, previous.data(), sizeof previous) != sizeof previous)) return false;
  if (!migrationAllowed(uid, previous)) {
    say("[%u] legacy settings belong to a different module UID; leaving them untouched\n", addr);
    return false;
  }
  int32_t values[K_COUNT];
  if (legacy.getBytes(oldKey, values, sizeof values) != sizeof values) return false;
  legacy.end();
  // Record the owner first, so losing power mid-copy cannot hand these settings to a replacement.
  if (!legacy.begin(NVS_NS, false) ||
      legacy.putBytes(binding, uid.data(), sizeof uid) != sizeof uid) return false;
  if (!savedValid[addr] && !storeSettings(addr, values)) return false;
  legacy.remove(oldKey);
  return true;
}

static void rememberUid(uint8_t addr, const Ping &ping) {
  auto &record = modules[addr];
  if (record.hasUid && moduleUid(record.ping.uid) == moduleUid(ping.uid)) {
    record.ping = ping;
    return;
  }
  record = {};
  waitingStart[addr] = {};
  startLimit.forget(addr);
  record.ping = ping;
  record.hasUid = true;
  savedValid[addr] = false;
  pushPending[addr] = false;
  savedValid[addr] = readUidSettings(addr);
  migrateSettings(addr);
}

bool begin(HardwareSerial &bus, Pins p) {
  if (queueReady()) return false;
  Bus = &bus;
  pins = p;
#ifdef SFCTL_COOPERATIVE
  initializeBus();
  return busWorkerReady();
#else
  jobs = xQueueCreate(BUS_QUEUE_DEPTH, sizeof(BusJob));
  if (!jobs) return false;
#if CONFIG_IDF_TARGET_ESP32S3 && !CONFIG_FREERTOS_UNICORE
  const BaseType_t result = xTaskCreatePinnedToCore(runBus, "sfbus", 6144, nullptr,
                                                  tskIDLE_PRIORITY + 2, &busTask,
                                                  ARDUINO_RUNNING_CORE == 0 ? 1 : 0);
#else
  const BaseType_t result = xTaskCreate(runBus, "sfbus", 6144, nullptr, tskIDLE_PRIORITY + 2, &busTask);
#endif
  if (result == pdPASS) return true;
  vQueueDelete(jobs);
  jobs = nullptr;
  return false;
#endif
}

void setBusPower(bool powered) {
  busPower.store(carrier::nextPowerGeneration(busPower.load(), powered));
}

void setBusPowerAlert(int pin) { powerAlertPin.store(pin); }

bool busPowered() {
  const int alert = powerAlertPin.load();
  return !(busPower.load() & 1) && (alert < 0 || digitalRead(alert) == HIGH);
}
uint32_t busPowerGeneration() { return busPower.load(); }

static bool allowBus() {
  if (busPowered()) return true;
  if (pins.enumHead >= 0) digitalWrite(pins.enumHead, LOW);
  return false;
}

bool busWorkerReady() { return busInitialized.load(); }

// Who drives DE+RE. On the ESP32 the UART driver does: it raises the pin with the first byte and drops it in its
// transmit-done interrupt. Doing it from the bus task instead leaves the bus held whenever Wi-Fi preempts the
// task after the last byte: up to 5.6 ms was measured, and a module replies 500 us after a frame.
#ifdef SFCTL_COOPERATIVE
static void driveDe(bool on) { digitalWrite(pins.de, on ? HIGH : LOW); }
static bool beginDe() { return true; }
#else
static void driveDe(bool) {}
static bool beginDe() {
  return Bus->setPins(-1, -1, -1, pins.de) && Bus->setMode(UART_MODE_RS485_HALF_DUPLEX);
}
#endif

static void initializeBus() {
  pinMode(pins.de, OUTPUT);
  digitalWrite(pins.de, LOW);
  if (pins.enumHead >= 0) { pinMode(pins.enumHead, OUTPUT); digitalWrite(pins.enumHead, LOW); }
  Bus->begin(BAUD, SERIAL_8N1, pins.rx, pins.tx);
  busDelay(300);
  const bool deReady = beginDe();
  if (!deReady) Console.println("RS-485: the UART refused half-duplex mode; the bus is off");
  busInitialized.store(static_cast<bool>(*Bus) && deReady);
}

static void dispatchBusJob(const BusJob &job) {
  const bool allowed = carrier::permitsBusJob(busPowerGeneration(), job.generation);
  if (job.exclusive) {
    busExclusive = true;
    job.exclusive(job.context, allowed);
    busExclusive = false;
    return;
  }
  Frame reply{};
  bool ok = allowed && requestOnBus(job.addr, job.cmd, reply, job.payload, job.len, job.tries);
  if (job.callback) job.callback(job.context, ok, reply);
}

#ifdef SFCTL_COOPERATIVE
bool serviceBus() {
  if (onBusTask() || !queueReady()) return false;
  allowBus();
  if (jobs.empty()) return false;
  const auto job = jobs.front();
  jobs.pop_front();
  inBusWorker = true;
  dispatchBusJob(job);
  inBusWorker = false;
  return true;
}

static bool enqueueBusJob(const BusJob &job, BusWait wait) {
  while (jobs.size() >= BUS_QUEUE_DEPTH) {
    if (!wait || !serviceBus()) return false;
  }
  jobs.push_back(job);
  return true;
}
#else
static bool enqueueBusJob(const BusJob &job, BusWait wait) {
  return xQueueSend(jobs, &job, wait) == pdPASS;
}

static void runBus(void *) {
  initializeBus();
  for (;;) {
    BusJob job;
    allowBus();
    if (xQueueReceive(jobs, &job, pdMS_TO_TICKS(10)) != pdTRUE) continue;
    dispatchBusJob(job);
  }
}
#endif

// ---------------------------------------------------------------- bus ---

static bool sendFrame(uint8_t addr, uint8_t cmd, const void *p, uint8_t n) {
  if (!allowBus()) return false;
  uint8_t buf[MAX_FRAME];
  size_t len = encode(buf, addr, cmd, p, n);
  for (int pending = Bus->available(); pending > 0; pending--) Bus->read();   // drop stale bytes
  driveDe(true);
  Bus->write(buf, len);
  Bus->flush();                                // returns after the last bit
  driveDe(false);
  return true;
}

static bool waitReply(uint8_t addr, uint8_t cmd, Frame &out, uint32_t replyMs = REPLY_MS) {
  uint32_t t0 = millis();
  while (millis() - t0 < replyMs && allowBus()) {
    while (Bus->available()) {
      if (parser.feed(Bus->read(), millis())) {
        const Frame &f = parser.frame();
        if (f.addr == addr && f.cmd == (cmd | REPLY)) { out = f; return true; }
      }
    }
#ifdef SFCTL_COOPERATIVE
    delay(1);
#else
    vTaskDelay(1);
#endif
  }
  return false;
}

static bool requestOnBus(uint8_t addr, uint8_t cmd, Frame &out, const void *p, uint8_t n, int tries,
                         uint32_t replyMs) {
  if (addr == ADDR_BCAST) return sendFrame(addr, cmd, p, n);
  // ERASE clears the metadata page and the whole application slot: 28 pages on the G031 at up to 40 ms each
  // (datasheet t_ERASE max), about 1.1 s. Wait long enough that a slow but successful erase is acknowledged.
  if (cmd == C_UPDATE_ERASE) replyMs = 2000;
  for (int i = 0; i < tries; i++) {
    if (!sendFrame(addr, cmd, p, n)) return false;
    if (waitReply(addr, cmd, out, replyMs)) return true;
    if (!busPowered()) return false;
    timeoutCount++;
  }
  return false;
}

static bool queueRequest(uint8_t addr, uint8_t cmd, const void *p, uint8_t n, int tries,
                         ReplyFn callback, void *context, BusWait wait) {
  if (!queueReady() || n > MAX_PAYLOAD || (n && !p) || tries < 1) return false;
  BusJob job{};
  job.generation = busPowerGeneration();
  if (!busPowered()) return false;
  job.addr = addr;
  job.cmd = cmd;
  job.len = n;
  job.tries = tries;
  if (n) memcpy(job.payload, p, n);
  job.callback = callback;
  job.context = context;
  return enqueueBusJob(job, wait);
}

bool postRequest(uint8_t addr, uint8_t cmd, const void *p, uint8_t n, int tries,
                 ReplyFn callback, void *context) {
  return queueRequest(addr, cmd, p, n, tries, callback, context, NO_WAIT);
}

bool ModuleUpdateBus::post(Read source, Complete finished, void *callbackContext,
                           uint32_t powerGeneration) {
  if (!queueReady() || !source || !finished || read || !busPowered() || onBusTask()) return false;
  read = source;
  complete = finished;
  context = callbackContext;
  generation = powerGeneration;
  if (busPowerGeneration() != generation) {
    read = nullptr;
    return false;
  }
  BusJob entry{};
  entry.generation = generation;
  entry.exclusive = run;
  entry.context = this;
  if (enqueueBusJob(entry, NO_WAIT)) return true;
  read = nullptr;
  return false;
}

void ModuleUpdateBus::run(void *arg, bool allowed) {
  auto &transfer = *static_cast<ModuleUpdateBus *>(arg);
  const auto powered = [&] {
    return allowed && busPowered() && busPowerGeneration() == transfer.generation;
  };
  // Keep the bus quiet while a module erases or programs a flash page.
  constexpr uint32_t DATA_SETTLE_MS = 50;
  constexpr uint32_t UPDATE_REPLY_MS = 2000;   // BEGIN can erase the whole slot first (see requestOnBus)
  Frame request{};
  while (powered() && transfer.job.next(request, [&](uint32_t offset, uint8_t *bytes, size_t length) {
    return transfer.read(transfer.context, offset, bytes, length);
  })) {
    if (!powered()) break;
    Frame reply{};
    bool ok = requestOnBus(request.addr, request.cmd, reply, request.data, request.len, 1,
                           UPDATE_REPLY_MS);
    if (!ok && request.addr != ADDR_BCAST && powered())
      ok = requestOnBus(request.addr, request.cmd, reply, request.data, request.len, 1,
                        UPDATE_REPLY_MS);
    if (ok && request.cmd == C_UPDATE_DATA && request.addr == ADDR_BCAST)
#ifdef SFCTL_COOPERATIVE
      delay(DATA_SETTLE_MS + 1);
#else
      vTaskDelay(pdMS_TO_TICKS(DATA_SETTLE_MS) + 1);
#endif
    if (!powered()) break;
    transfer.job.finish(ok, reply);
  }
  if (!transfer.job.done()) transfer.job.transportLost();
  transfer.complete(transfer.context, transfer.job);
}

static bool transact(uint8_t addr, uint8_t cmd, Frame &out, const void *p, uint8_t n, int tries) {
  if (n > MAX_PAYLOAD || (n && !p) || tries < 1) return false;
  if (onBusTask()) return busExclusive && requestOnBus(addr, cmd, out, p, n, tries);
#ifdef SFCTL_COOPERATIVE
  struct Result {
    Frame &reply;
    bool done = false;
    bool ok = false;
  } result{out};
  auto complete = [](void *context, bool ok, const Frame &reply) {
    auto &result = *static_cast<Result *>(context);
    result.ok = ok;
    if (ok) result.reply = reply;
    result.done = true;
  };
  if (!queueRequest(addr, cmd, p, n, tries, complete, &result, WAIT)) return false;
  while (!result.done) serviceBus();
#else
  StaticSemaphore_t storage;
  struct Result {
    SemaphoreHandle_t ready;
    Frame &reply;
    bool ok;
  } result{xSemaphoreCreateBinaryStatic(&storage), out, false};
  auto complete = [](void *context, bool ok, const Frame &reply) {
    auto &result = *static_cast<Result *>(context);
    result.ok = ok;
    if (ok) result.reply = reply;
    xSemaphoreGive(result.ready);
  };
  if (!queueRequest(addr, cmd, p, n, tries, complete, &result, portMAX_DELAY)) return false;
  xSemaphoreTake(result.ready, portMAX_DELAY);
#endif
  return result.ok;
}

static int8_t driveDuty(uint8_t cmd, const uint8_t *payload, uint8_t n) {
  return cmd == C_DRIVE && n ? static_cast<int8_t>(payload[0]) : 0;
}

static void dropWaiting(uint8_t addr) {
  for (int a = 1; a <= MAX_ADDR; a++) {
    if (addr != ADDR_BCAST && a != addr) continue;
    waitingStart[a] = {};
    modules[a].waiting = false;
  }
}

bool request(uint8_t addr, uint8_t cmd, Frame &out, const void *p, uint8_t n, int tries) {
  // Before the bus: a stop that doesn't get through must not start motors later.
  if (cmd == C_STOP || (cmd == C_DRIVE && n && !driveDuty(cmd, static_cast<const uint8_t *>(p), n))) dropWaiting(addr);
  const bool ok = transact(addr, cmd, out, p, n, tries);
  if (ok && cmd == C_SET && n == sizeof(SetMsg)) {
    SetMsg m;
    memcpy(&m, p, sizeof m);
    for (int a = 1; a <= MAX_ADDR; a++) if (addr == ADDR_BCAST || a == addr) startLimit.set(a, m.key, m.value);
  }
  return ok;
}

bool busRecentlyUp(uint32_t now) {
  const uint32_t last = lastBusReply.load();
  return last != 0 && now - last <= 10000;
}

uint32_t timeouts() { return timeoutCount; }
void clearTimeouts() { timeoutCount = 0; }

// ------------------------------------------------------------ modules ---

// One module's address (not broadcast): everything indexed per address checks this first.
static bool inRange(uint8_t addr) { return addr >= 1 && addr <= MAX_ADDR; }

const Module *module(uint8_t addr) { return inRange(addr) ? &modules[addr] : nullptr; }
uint8_t addressForUid(const ModuleUid &uid) {
  uint8_t match = 0;
  if (uid == ModuleUid{}) return 0;
  for (int addr = 1; addr <= MAX_ADDR; ++addr) {
    const auto &record = modules[addr];
    if (!record.known || !record.hasUid || moduleUid(record.ping.uid) != uid) continue;
    if (match) return 0;
    match = addr;
  }
  return match;
}

bool known(uint8_t addr) { return inRange(addr) && modules[addr].known; }

static void noteReply(uint8_t addr) {
  modules[addr].known = true;
  modules[addr].lastSeen = millis();
  lastBusReply.store(modules[addr].lastSeen);
}

static void serviceStarts();

void trackMotion(uint8_t addr) {
  if (!known(addr)) return;
  modules[addr].moving = true;
  statusSchedule.defer(addr, millis());
}

uint8_t pollStatus(Status &s) {
  serviceStarts();
  const uint8_t addr = statusSchedule.next(millis(), modules);
  if (!addr) return 0;
  const bool received = getStatus(addr, s);
  statusSchedule.defer(addr, millis());
  return received && !modules[addr].waiting ? addr : 0;
}

// -------------------------------------------------------- motor starts ---

void setStartBudget(uint32_t budgetMa, uint32_t boardMa) {
  startBoard.store(boardMa);
  startBudget.store(budgetMa);
}

static bool limitStarts() {
  startLimit.configure(startBudget.load(), startBoard.load());
  return startLimit.enabled();
}

static unsigned knownModules() {
  unsigned count = 0;
  for (int a = 1; a <= MAX_ADDR; a++) count += modules[a].known;
  return count;
}

static MotorLoad loadOf(uint8_t addr, uint8_t cmd, int8_t drive) {
  int32_t values[K_COUNT];
  if (!startLimit.settingsKnown(addr)) getCfg(addr, values);   // records them; without a reply the most is assumed
  return startLimit.loadFor(addr, cmd, drive);
}

static void noteStart(uint8_t addr, uint8_t cmd, const MotorLoad &load) {
  if (cmd == C_IDENT && startLimit.turning(addr)) return;       // a moving module only blinks
  startLimit.started(addr, load, millis());
  trackMotion(addr);                                            // polled until idle, which frees its share
}

bool canStart(uint8_t addr, uint8_t cmd) {
  if (!limitStarts() || !inRange(addr)) return true;
  return startLimit.fits(addr, loadOf(addr, cmd, 0), millis(), knownModules());
}

bool startsWaiting() {
  for (const auto &module : modules) if (module.waiting) return true;
  return false;
}

void cancelStarts() { dropWaiting(ADDR_BCAST); }

uint8_t takeFailedStart() {
  for (int a = 1; a <= MAX_ADDR; a++) {
    if (!waitingStart[a].failed) continue;
    waitingStart[a] = {};
    return a;
  }
  return 0;
}

static void wait(uint8_t addr, uint8_t cmd, const uint8_t *payload, uint8_t n) {
  auto &entry = waitingStart[addr];
  entry = {};
  entry.cmd = cmd;
  entry.len = n;
  memcpy(entry.payload, payload, n);
  modules[addr].waiting = true;
  trackMotion(addr);
}

Start startMotor(uint8_t addr, uint8_t cmd, Status &reply, const void *p, uint8_t n) {
  uint8_t payload[sizeof(WaitingStart::payload)]{};
  if (n > sizeof payload || (n && !p) || (addr != ADDR_BCAST && !inRange(addr))) return Start::failed;
  if (n) memcpy(payload, p, n);
  dropWaiting(addr);                                            // the new command replaces it
  const int8_t drive = driveDuty(cmd, payload, n);
  const bool limited = limitStarts() && startsMotor(cmd) && !(cmd == C_DRIVE && !drive);

  if (addr != ADDR_BCAST) {
    MotorLoad load;
    if (limited) {
      load = loadOf(addr, cmd, drive);
      // A module that isn't homed refuses a flap without moving: let it answer.
      const auto &record = modules[addr];
      const bool refuses = cmd == C_FLAP && record.hasStatus && !(record.status.flags & F_HOMED);
      if (!refuses && !startLimit.fits(addr, load, millis(), knownModules())) {
        if (!known(addr)) return Start::failed;
        wait(addr, cmd, payload, n);
        say("[%u] waits for other motors (motor current limit)\n", addr);
        return Start::waiting;
      }
      noteStart(addr, cmd, load);                               // first: a lost reply doesn't mean it isn't moving
    }
    return getStatus(addr, reply, cmd, payload, n) ? Start::sent : Start::failed;
  }

  Frame none;
  if (!limited) return request(addr, cmd, none, payload, n) ? Start::sent : Start::failed;
  MotorLoad loads[MAX_ADDR + 1];
  uint32_t total = 0;
  const unsigned count = knownModules();
  for (int a = 1; a <= MAX_ADDR; a++) {
    if (!known(a)) continue;
    loads[a] = loadOf(a, cmd, drive);
    total += loads[a].startMa;
  }
  if (startLimit.fitsAll(total, count)) {
    if (!request(addr, cmd, none, payload, n)) return Start::failed;
    for (int a = 1; a <= MAX_ADDR; a++) if (known(a)) noteStart(a, cmd, loads[a]);
    return Start::sent;
  }
  for (int a = 1; a <= MAX_ADDR; a++) if (known(a)) wait(a, cmd, payload, n);
  say("[*] the motors start in turns (motor current limit)\n");
  return Start::waiting;
}

// Starts at most one waiting module.
static void serviceStarts() {
  constexpr uint8_t START_TRIES = 3;
  static uint8_t cursor = 0;
  if (!startsWaiting()) return;
  limitStarts();
  const unsigned count = knownModules();
  for (int i = 0; i < MAX_ADDR; i++) {
    cursor = cursor % MAX_ADDR + 1;
    const uint8_t addr = cursor;
    if (!modules[addr].waiting) continue;
    auto &entry = waitingStart[addr];
    const auto load = loadOf(addr, entry.cmd, driveDuty(entry.cmd, entry.payload, entry.len));
    if (!startLimit.fits(addr, load, millis(), count)) continue;
    // A module that has reset gets its settings back first: nothing moves on the compiled defaults.
    Status status{};
    if (restoreIfReset(addr)) {
      noteStart(addr, entry.cmd, load);
      if (getStatus(addr, status, entry.cmd, entry.payload, entry.len)) {
        entry = {};
        modules[addr].waiting = false;
        return;
      }
    }
    if (++entry.tries < START_TRIES) return;
    entry = {};
    entry.failed = true;
    modules[addr].waiting = false;
    say("[%u] did not take its waiting command\n", addr);
    return;
  }
}

bool hasSaved(uint8_t addr) { return inRange(addr) && modules[addr].hasUid && savedValid[addr]; }
bool getSaved(uint8_t addr, int32_t *out) {
  if (!hasSaved(addr)) return false;
  memcpy(out, saved[addr], sizeof saved[addr]);
  return true;
}

// The module clears F_FRESH on the first SET it accepts, so F_FRESH can't tell whether a push finished:
// pushPending stays set until every key has gone through, and getStatus() retries until it has.
static bool pushSaved(uint8_t addr) {
  if (!savedValid[addr]) { pushPending[addr] = false; return true; }
  pushPending[addr] = true;
  Frame f;
  for (int k = 0; k < K_COUNT; k++) {
    SetMsg m = { (uint8_t)k, saved[addr][k] };
    if (!request(addr, C_SET, f, &m, sizeof m)) { say("[%u] settings push failed, will retry\n", addr); return false; }
  }
  pushPending[addr] = false;
  say("[%u] module had reset: pushed its saved settings\n", addr);
  return true;
}

bool getStatus(uint8_t addr, Status &s, uint8_t cmd, const void *p, uint8_t n) {
  if (!inRange(addr)) return false;
  Frame f;
  if (!request(addr, cmd, f, p, n) || f.len < sizeof(Status)) return false;
  memcpy(&s, f.data, sizeof s);
  startLimit.heard(addr, s.mode == M_IDLE, millis());
  if (s.flags & F_FRESH) startLimit.setAll(addr, KEY_DEFAULTS);   // it has reset
  if (!modules[addr].hasUid || (s.flags & F_FRESH)) {
    Ping identity{};
    if (!ping(addr, identity)) return false;
  }
  noteReply(addr);
  if (((s.flags & F_FRESH) || pushPending[addr]) && savedValid[addr]) {
    pushSaved(addr);
    Frame g;
    if (request(addr, C_STATUS, g) && g.len >= sizeof s) {
      memcpy(&s, g.data, sizeof s);
      noteReply(addr);
    }
  }
  auto &m = modules[addr];
  m.status = s;
  m.hasStatus = true;
  m.moving = s.mode != M_IDLE;
  return true;
}

bool settingsReady(uint8_t addr) { return inRange(addr) && !pushPending[addr]; }

bool getCfg(uint8_t addr, int32_t *out) {
  if (!inRange(addr)) return false;
  Frame f;
  if (!request(addr, C_GET, f) || f.len < sizeof(int32_t) * K_COUNT) return false;
  memcpy(out, f.data, sizeof(int32_t) * K_COUNT);
  startLimit.setAll(addr, out);
  return true;
}

bool setKey(uint8_t addr, uint8_t key, int32_t value) {
  SetMsg m = { key, value };
  Frame f;
  return request(addr, C_SET, f, &m, sizeof m);
}

bool ping(uint8_t addr, Ping &p, int tries) {
  if (!inRange(addr)) return false;
  Frame f;
  if (!request(addr, C_PING, f, nullptr, 0, tries) || !decodePing(f.data, f.len, p)) return false;
  rememberUid(addr, p);
  noteReply(addr);
  return true;
}

static void forgetModule(uint8_t addr) {
  modules[addr] = {};
  waitingStart[addr] = {};
  startLimit.forget(addr);
  savedValid[addr] = pushPending[addr] = false;
}

int scan(int maxAddr, void (*found)(uint8_t addr, const Ping &p)) {
  int count = 0;
  for (int a = 1; a <= maxAddr && a <= MAX_ADDR; a++) {
    Ping p;
    if (ping(a, p, 1)) {
      count++;
      if (found) found(a, p);
      restoreIfReset(a);                       // a module that just powered up gets its settings back now
    } else {
      forgetModule(a);
    }
  }
  timeoutCount = 0;
  return count;
}

// ---------------------------------------------------------- enumeration ---

static const uint32_t DISCOVER_WINDOW_MS = DISCOVER_SLOTS * SLOT_US / 1000 + 12;
static const int      MAX_PER_ROUND = 4;       // rows answering one discover together

// Every valid reply to `cmd` from address 0 that arrives within windowMs. sawBytes: anything at all was heard
// (a clash between two modules in the same slot corrupts both frames, so bytes without a frame = try again).
static int collect(uint8_t cmd, Frame *out, int max, bool &sawBytes) {
  int n = 0;
  sawBytes = false;
  uint32_t t0 = millis();
  while (millis() - t0 < DISCOVER_WINDOW_MS && allowBus()) {
    while (Bus->available()) {
      sawBytes = true;
      if (parser.feed(Bus->read(), millis())) {
        const Frame &f = parser.frame();
        if (f.addr == ADDR_NEW && f.cmd == (cmd | REPLY) && n < max) out[n++] = f;
      }
    }
#ifdef SFCTL_COOPERATIVE
    delay(1);
#else
    vTaskDelay(1);
#endif
  }
  return n;
}

// Gives each module that answered a discover round the next address. Returns how many took one. lost: an
// assign went unconfirmed; the module may hold that address anyway, so it can't be handed out again.
static int placeAll(const Frame *r, int n, uint8_t &next, int position, FoundFn found, bool &lost) {
  int placed = 0;
  for (int i = 0; i < n && next <= MAX_ADDR; i++) {
    Ping p;
    if (!decodePing(r[i].data, r[i].len, p)) continue;
    AssignMsg m;
    memcpy(m.uid, p.uid, sizeof m.uid);
    m.addr = next;
    Frame a;
    bool ok = false;
    for (int t = 0; t < 2 && !ok; t++) {
      if (!sendFrame(ADDR_NEW, C_ASSIGN, &m, sizeof m)) { lost = true; return placed; }
      ok = waitReply(next, C_ASSIGN, a);
    }
    Ping q;
    if (!ok) ok = ping(next, q, 2) && moduleUid(q.uid) == moduleUid(p.uid);          // the module may have taken the address and lost only its reply
    if (!ok) { say("module %08lx-%08lx-%08lx did not confirm address %u\n", (unsigned long)p.uid[0],
                   (unsigned long)p.uid[1], (unsigned long)p.uid[2], next); lost = true; return placed; }
    rememberUid(next, p);
    modules[next].enumPosition = position;
    noteReply(next);
    placed++;
    if (found) found(next, position, p);
    restoreIfReset(next);
    next++;
  }
  return placed;
}

static int enumerateOnBus(FoundFn found) {
  for (int a = 1; a <= MAX_ADDR; a++) {
    forgetModule(a);
  }

  // everyone forgets their address and drops ENUM_OUT; the head drops too so the whole chain is low
  if (pins.enumHead >= 0) digitalWrite(pins.enumHead, LOW);
  for (int i = 0; i < 2; i++) { sendFrame(ADDR_BCAST, C_UNASSIGN, nullptr, 0); delay(5); }
  delay(50);
  if (!allowBus()) return 0;
  if (pins.enumHead >= 0) digitalWrite(pins.enumHead, HIGH);
  delay(20);

  // One position at a time: discover rounds repeat until nobody eligible is left (a clash or more than
  // MAX_PER_ROUND heads leaves someone unplaced, who answers again), then C_ADVANCE moves every row on together.
  int count = 0;
  uint8_t next = 1;
  for (int position = 0; next <= MAX_ADDR && allowBus(); position++) {
    int placed = 0;
    bool lost = false;
    DiscoveryRounds rounds;
    while (!lost && next <= MAX_ADDR && rounds.retry()) {
      uint8_t seed = (uint8_t)esp_random();
      if (!sendFrame(ADDR_NEW, C_DISCOVER, &seed, 1)) return count;
      Frame r[MAX_PER_ROUND];
      bool heard;
      const int n = collect(C_DISCOVER, r, MAX_PER_ROUND, heard);
      const int assigned = placeAll(r, n, next, position, found, lost);
      placed += assigned;
      // Crowded rows can need many rounds. Bound retries without progress at this position.
      rounds.observe(heard, assigned > 0);
    }
    count += placed;
    if (lost || (!rounds.quiet() && next <= MAX_ADDR)) {   // an unconfirmed assignment would make advancing unsafe
      say("position %d: some modules could not be placed; stopped here, run enum again\n", position);
      break;
    }
    if (placed == 0 || next > MAX_ADDR) break;                    // nothing at this position = the end of every row
    for (int i = 0; i < 2; i++) { sendFrame(ADDR_BCAST, C_ADVANCE, nullptr, 0); delay(2); }
  }
  timeoutCount = 0;
  return count;
}

// One discover round, without unplacing anyone: how many modules are waiting for an address (a module
// that powered up after the last enumeration and has ENUM_IN high). Bytes without a whole reply (two
// modules in one slot) count as one. A module only answers a discover, so this changes nothing.
static int probeOnBus(FoundFn) {
  uint8_t seed = (uint8_t)esp_random();
  if (!sendFrame(ADDR_NEW, C_DISCOVER, &seed, 1)) return 0;
  Frame r[MAX_PER_ROUND];
  bool heard;
  const int n = collect(C_DISCOVER, r, MAX_PER_ROUND, heard);
  return n ? n : heard ? 1 : 0;
}

// Runs an operation that needs the bus to itself, after the work already queued.
static int exclusively(int (*operation)(FoundFn), FoundFn found) {
  if (!queueReady() || onBusTask() || !busPowered()) return 0;
#ifdef SFCTL_COOPERATIVE
  // Work queued before the operation stays ahead of it. Work posted by
  // callbacks during it is serviced after the exclusive operation.
  const auto generation = busPowerGeneration();
  auto pending = jobs.size();
  while (pending-- != 0) serviceBus();
  if (!carrier::permitsBusJob(busPowerGeneration(), generation)) return 0;
  inBusWorker = busExclusive = true;
  const int count = operation(found);
  inBusWorker = busExclusive = false;
  return count;
#else
  StaticSemaphore_t storage;
  struct Result {
    SemaphoreHandle_t ready;
    int (*operation)(FoundFn);
    FoundFn found;
    int count;
  } result{xSemaphoreCreateBinaryStatic(&storage), operation, found, 0};
  BusJob job{};
  job.context = &result;
  job.generation = busPowerGeneration();
  job.exclusive = [](void *context, bool allowed) {
    auto &result = *static_cast<Result *>(context);
    result.count = allowed ? result.operation(result.found) : 0;
    xSemaphoreGive(result.ready);
  };
  if (xQueueSend(jobs, &job, portMAX_DELAY) != pdPASS) return 0;
  xSemaphoreTake(result.ready, portMAX_DELAY);
  return result.count;
#endif
}

int enumerate(FoundFn found) { return exclusively(enumerateOnBus, found); }
int probeUnplaced() { return exclusively(probeOnBus, nullptr); }

// ------------------------------------------------------------ settings ---

// Only a write that reached flash counts: the RAM copy (what gets pushed after a reset) changes with it.
bool storeSettings(uint8_t addr, const int32_t *v) {
  if (!inRange(addr)) return false;
  Ping identity{};
  if (!modules[addr].hasUid && !ping(addr, identity)) return false;
  Preferences storage;
  UidStorageKey name({});
  const size_t len = sizeof(int32_t) * K_COUNT;
  const bool ok = openUidSettings(storage, addr, false, name) && storage.putBytes(name.key, v, len) == len;
  if (!ok) { say("[%u] writing settings to flash failed\n", addr); return false; }
  memcpy(saved[addr], v, len); savedValid[addr] = true;
  return true;
}

// Every setting change is kept on the ESP32 straight away, so there is no separate 'save' to forget.
bool autoSave(uint8_t addr) {
  int32_t v[K_COUNT];
  return getCfg(addr, v) && storeSettings(addr, v);
}

// Clears the RAM copy only once the key is gone from flash, so a failed delete can't come back after a reboot.
bool forget(uint8_t addr) {
  if (!inRange(addr)) return false;
  if (!modules[addr].hasUid) return false;
  Preferences legacy;
  const auto uid = moduleUid(modules[addr].ping.uid);
  if (legacy.begin(NVS_NS, false)) {
    for (unsigned old = 1; old <= MAX_ADDR; ++old) {
      char binding[8], oldKey[8];
      key(oldKey, sizeof oldKey, old);
      snprintf(binding, sizeof binding, "b%u", old);
      ModuleUid previous{};
      if (legacy.getBytesLength(binding) == sizeof previous &&
          legacy.getBytes(binding, previous.data(), sizeof previous) == sizeof previous &&
          previous == uid && legacy.isKey(oldKey) && !legacy.remove(oldKey)) return false;
    }
  }
  Preferences storage;
  UidStorageKey name({});
  bool ok = !savedValid[addr] || (openUidSettings(storage, addr, false, name) &&
                                 (storage.remove(name.key) || !storage.isKey(name.key)));
  if (!ok) { say("[%u] deleting settings from flash failed\n", addr); return false; }
  savedValid[addr] = false;
  pushPending[addr] = false;
  return true;
}

// A module that has reset still runs the compiled defaults. Reading its status makes getStatus() push its
// saved settings back, so do this before the first real command to it.
// False while a reset module's stored settings still haven't all gone through (the push is retried on
// the next status read). A module that doesn't answer at all isn't a failure here: commands to it fail anyway.
bool restoreIfReset(uint8_t addr) {
  Status s;
  if (addr != ADDR_BCAST) {
    if (!inRange(addr)) return false;
    getStatus(addr, s);  // still discover F_FRESH before allowing a motion command
    return !pushPending[addr];
  }
  bool ok = true;
  for (int a = 1; a <= MAX_ADDR; a++) if (known(a)) { getStatus(a, s); ok = ok && !pushPending[a]; }
  return ok;
}

// --------------------------------------------------------- procedures ---

struct Calibration {
  uint8_t addr = 0;
  bool homing = false;
  HomeWait wait;
  int revs = 0, homes = 0;
  int32_t v[K_COUNT], edges[33];
};
static Calibration cal;

bool calibrating() { return cal.addr != 0; }

static void abandonCalibration() {
  const uint8_t addr = cal.addr;
  bool restored = setKey(addr, K_CPR, cal.v[K_CPR]);
  restored = setKey(addr, K_REST, cal.v[K_REST]) && restored;   // attempt both
  if (restored) say("[%u] calibration abandoned, settings restored\n", addr);
  else say("[%u] calibration abandoned; restoring cpr/rest failed: check 'cfg' (cpr should be %ld)\n",
           addr, (long)cal.v[K_CPR]);
  cal.addr = 0;
}

void calibrate(uint8_t addr, int revs) {
  if (calibrating()) return;
  if (startsWaiting()) { say("[%u] motors are still waiting to start; try again\n", addr); return; }
  if (revs < 1 || revs > 32) { say("[%u] cal needs 1..32 revs\n", addr); return; }
  if (!getCfg(addr, cal.v)) { say("[%u] no reply\n", addr); return; }

  cal.addr = addr;
  cal.revs = revs;
  cal.homes = 0;
  cal.homing = false;
  // Stay at the magnet. The temporary cpr keeps the missing-edge guard clear.
  if (!setKey(addr, K_REST, -1) || !setKey(addr, K_CPR, 200000)) {
    say("[%u] no reply while preparing\n", addr);
    abandonCalibration();
    return;
  }
  say("[%u] calibrating: %d drum revs at home duty %ld%% ('x' stops)\n", addr, revs, (long)cal.v[K_HOME]);
}

static void finishCalibration() {
  const uint8_t addr = cal.addr;
  auto &v = cal.v;
  auto &edges = cal.edges;
  const int revs = cal.revs;
  const int32_t oldCpr = v[K_CPR];
  int32_t cpr = calib::cprFromEdges(edges, revs);
  int32_t spread = calib::revSpread(edges, revs, cpr);
  // The slow zone, decel zone and brake lead were tuned in counts for 10856/rev: keep them the same share of a flap.
  int32_t zone = calib::rescale(v[K_ZONE], cpr, oldCpr), dzone = calib::rescale(v[K_DZONE], cpr, oldCpr);
  int32_t lead = calib::rescale(v[K_LEAD], cpr, oldCpr), foff = calib::rescale(v[K_FOFF], cpr, oldCpr);
  // Every write is attempted (rest must leave its temporary -1 even if another key failed). Only a
  // complete set is stored; after a partial one the previous stored settings stay, so the module gets
  // them back on its next reset.
  const struct { uint8_t key; int32_t value; } w[] = {
    {K_CPR, cpr}, {K_ZONE, zone}, {K_DZONE, dzone}, {K_LEAD, lead}, {K_FOFF, foff}, {K_REST, v[K_REST]} };
  bool written = true;
  for (const auto &kv : w) written = setKey(addr, kv.key, kv.value) && written;
  if (!written) {
    say("[%u] measured cpr %ld, but not every setting reached the module; nothing stored. Check 'cfg' and run cal again\n",
        addr, (long)cpr);
    return;
  }
  if (!autoSave(addr))
    say("[%u] the module has the new settings but storing them here failed: run 'save' before it resets\n", addr);
  say("[%u] cpr %ld counts/rev (was %ld; revs agree within %ld counts) = %.1f counts/flap\n",
       addr, (long)cpr, (long)oldCpr, (long)spread, (float)cpr / v[K_FLAPS]);
  say("[%u] scaled zone %ld, dzone %ld, lead %ld, foff %ld. Next: f 0, nudge with 'go <counts>', then 'here 0'. 'save' when done\n",
       addr, (long)zone, (long)dzone, (long)lead, (long)foff);
}

void serviceCalibration(bool abort) {
  if (!calibrating()) return;
  const uint8_t addr = cal.addr;
  Frame f;
  if (abort) {
    request(ADDR_BCAST, C_STOP, f);
    say("stopped\n");
    abandonCalibration();
    return;
  }
  if (!cal.homing) {
    Status started{};
    if (!canStart(addr, C_HOME)) { pollStatus(started); return; }   // other modules still move
    if (startMotor(addr, C_HOME, started) != Start::sent) { cancelStarts(); abandonCalibration(); return; }
    cal.wait.start(millis());
    cal.homing = true;
    return;
  }

  const auto step = cal.wait.next(millis());
  if (step == HomeWait::WAITING) return;
  if (step == HomeWait::EXPIRED) {
    request(addr, C_STOP, f);
    say("[%u] timed out\n", addr);
    abandonCalibration();
    return;
  }
  Status s{};
  const bool received = getStatus(addr, s);
  const auto result = HomeWait::reply(received, s);
  if (result == HomeWait::WAITING) return;
  if (result == HomeWait::FAILED) {
    const char *why = s.stop < sizeof STOP_NAMES / sizeof STOP_NAMES[0] ? STOP_NAMES[s.stop] : "?";
    say("[%u] home failed: %s\n", addr, why);
    abandonCalibration();
    return;
  }

  const int i = cal.homes++;
  cal.edges[i] = s.count - s.aux;
  if (i) say("  rev %d: %ld counts\n", i, (long)(cal.edges[i] - cal.edges[i - 1]));
  cal.homing = false;
  if (i == cal.revs) {
    finishCalibration();
    cal.addr = 0;
  }
}

void markHere(uint8_t addr, int n) {
  int32_t v[K_COUNT];
  Status s;
  if (!getCfg(addr, v) || !getStatus(addr, s)) { say("[%u] no reply\n", addr); return; }
  if (!(s.flags & F_HOMED)) { say("[%u] not homed, run home first\n", addr); return; }
  int32_t foff = calib::foffForHere(v[K_FOFF], s.flapX100 / 100.0f, n, v[K_FLAPS], v[K_CPR]);
  if (!setKey(addr, K_FOFF, foff)) { say("[%u] no reply, foff unchanged\n", addr); return; }
  bool stored = autoSave(addr);
  say("[%u] was reading flap %.2f; foff %ld -> %ld, so this is now flap %d (%s)\n",
       addr, s.flapX100 / 100.0f, (long)v[K_FOFF], (long)foff, n,
       stored ? "saved" : "NOT stored here: run 'save' before the module resets");
}

}  // namespace sfctl
