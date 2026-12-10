// Split-flap controller: the default build, a serial console for driving modules on the bench.
// The module handling is lib/sfctl; this file is the console on top of it (commands, printing,
// follow / watch / cycle).
//
// Targets: ESP32-WROOM DevKit V1 (env esp32dev), ESP32-S3 (env s3), ESP32-C3 (env c3).
//   USB serial 115200, type ? for commands. 250 kbps bus (sfbus.h).
//   ESP32: UART2 RX GPIO16, TX GPIO17, DE+RE GPIO4.  S3 / C3: UART1 RX GPIO5, TX GPIO6, DE+RE GPIO4.
//   DE is unused with the bridge board.
//
// Commands go to the selected module (default 1), or prefix an address: "2 home", "* f 5" (* = all,
// no replies). Motion commands are followed until the module stops, then the result is printed.
// Settings live on the ESP32 and are pushed back automatically whenever that module reports a reset.
#include <Arduino.h>
#include <cmath>
#include <cstring>
#include "sfctl.h"
#ifndef SFCTL_COOPERATIVE
#include <freertos/task.h>
#include <atomic>
#include <memory>
#include <esp_random.h>
#include "board_services.h"
#include "network_console.h"
#include "module_update_bus.h"
#include "module_update_store.h"
#include "runtime.h"
#include "version.h"
#include "web.h"
#else
#include "bench.h"
#endif
#ifdef SFCTL_PROFILE_LOOP
#include <atomic>
#endif
#include "console_parse.h"

using namespace sfbus;
using sfctl::MAX_ADDR;

static const uint32_t FOLLOW_MAX_MS = 30000;

static uint8_t  cur = 1;                       // selected module
static bool     following[MAX_ADDR + 1];
static uint32_t followStart[MAX_ADDR + 1];
static uint32_t watchMs = 0, lastWatch = 0;
static uint8_t  cycleAddr = 0;
static int      cycleLeft = 0, cycleFlaps = 52, cycleNext = 0;
static uint32_t cycleAt = 0;
static bool     cycleInFlight = false;
static bool     manualActivity = false;
static bool     cycleFailed = false;           // cycleAddr == ADDR_BCAST: some module stopped short

#ifndef SFCTL_COOPERATIVE   // module updates need LittleFS and the ESP32 bus worker
namespace {

using namespace sfbus::update;
using UpdateJob = sfctl::ModuleUpdateJob<MAX_ADDR>;

struct ConsoleUpdate {
  fs::File image;
  std::unique_ptr<sfctl::ModuleUpdateBus> bus;
  uint8_t addresses[MAX_ADDR]{};
  UpdateJob::Outcome outcomes[MAX_ADDR]{};
  Result results[MAX_ADDR]{};
  size_t count = 0;
  std::atomic<bool> complete{false};
};

std::unique_ptr<ConsoleUpdate> moduleUpdate;

const char *outcomeName(UpdateJob::Outcome outcome) {
  switch (outcome) {
    case UpdateJob::Outcome::pending: return "pending";
    case UpdateJob::Outcome::committed: return "installed";
    case UpdateJob::Outcome::rejected: return "rejected by the module";
    case UpdateJob::Outcome::transportError: return "failed: no reply";
    case UpdateJob::Outcome::sourceError: return "failed: image read error";
  }
  return "?";
}

const char *resultName(Result result) {
  switch (result) {
    case Result::ok: return "ok";
    case Result::invalid: return "invalid request";
    case Result::incompatible: return "incompatible image";
    case Result::tooLarge: return "image too large";
    case Result::downgrade: return "downgrade refused";
    case Result::badCrc: return "CRC mismatch";
    case Result::noTransfer: return "no transfer";
    case Result::missingData: return "missing data";
    case Result::flashError: return "flash error";
  }
  return "?";
}

bool updateCommand(uint8_t address, uint8_t command) {
  Frame reply{};
  return sfctl::request(address, command, reply, nullptr, 0, 1) &&
         reply.len == sizeof(ReplyMsg) && read32(reply.data) == 0 &&
         reply.data[4] == uint8_t(Result::ok);
}

void startModuleUpdate(uint8_t address, const std::string &path, bool revert) {
  auto transfer = std::make_unique<ConsoleUpdate>();
  Image image{};
  constexpr uint32_t MAX_MODULE_IMAGE = 64 * 1024;
  const auto status = sfctl::openModuleImage(path.c_str(), MAX_MODULE_IMAGE, transfer->image, image);
  if (status != Validation::ok) {
    Serial.printf("Module image validation failed (%u)\n", unsigned(status));
    return;
  }
  const uint32_t generation = sfctl::busPowerGeneration();
  uint32_t id = esp_random();
  if (!id) id = 1;
  transfer->bus = std::make_unique<sfctl::ModuleUpdateBus>(
      BeginMsg{id, image.size, image.crc, image.version, image.chip, image.revision,
               uint8_t(revert ? ALLOW_DOWNGRADE : 0)});
  Frame stopReply{};
  if (!sfctl::request(ADDR_BCAST, C_STOP, stopReply)) {
    Serial.println("Module bus unavailable");
    return;
  }
  uint8_t skipped[MAX_ADDR]{};
  size_t skippedCount = 0;
  const auto printSkipped = [&] {
    if (!skippedCount) return;
    Serial.print("Skipped:");
    for (size_t i = 0; i < skippedCount; ++i) Serial.printf(" %u", skipped[i]);
    Serial.println();
  };
  for (unsigned candidate = 1; candidate <= MAX_ADDR; ++candidate) {
    if (address == ADDR_BCAST ? !sfctl::known(candidate) : candidate != address) continue;
    if (!sfctl::busPowered() || sfctl::busPowerGeneration() != generation) break;
    Ping ping{};
    if (!sfctl::ping(candidate, ping, 2)) {
      Serial.printf("[%u] no reply, skipped\n", candidate);
      skipped[skippedCount++] = candidate;
      continue;
    }
    const char *reason = nullptr;
    if (!ping.bootloaderVersion) {
      reason = "no bootloader";
    } else {
      switch (validateTarget(image, MAX_MODULE_IMAGE, ping.chip, ping.revision, ping.applicationVersion,
                             revert)) {
        case Validation::ok:
          if (revert && image.version >= ping.applicationVersion) reason = "image is not older, use fwupdate";
          break;
        case Validation::downgrade: reason = "image is older than the installed one, use fwrevert"; break;
        case Validation::incompatible: reason = "image is for another chip or board revision"; break;
        case Validation::tooLarge: reason = "image too large"; break;
        default: reason = "image invalid"; break;
      }
    }
    if (reason) {
      Serial.printf("[%u] %s, skipped\n", candidate, reason);
      skipped[skippedCount++] = candidate;
      continue;
    }
    if (!updateCommand(candidate, C_UPDATE_ENTER)) {
      Serial.printf("[%u] did not enter the bootloader, skipped\n", candidate);
      skipped[skippedCount++] = candidate;
      continue;
    }
    if (transfer->bus->add(candidate)) transfer->addresses[transfer->count++] = candidate;
  }
  if (!transfer->count) {
    Serial.println("No modules accepted the update");
    printSkipped();
    return;
  }
  // Allow the last application to reset and start the bootloader before BEGIN.
  vTaskDelay(pdMS_TO_TICKS(150) + 1);
  const auto read = [](void *arg, uint32_t offset, uint8_t *bytes, size_t length) {
    return sfctl::readModulePayload(&static_cast<ConsoleUpdate *>(arg)->image, offset, bytes, length);
  };
  const auto finish = [](void *arg, const UpdateJob &job) {
    auto &transfer = *static_cast<ConsoleUpdate *>(arg);
    for (size_t i = 0; i < job.targetCount(); ++i) {
      transfer.outcomes[i] = job.outcome(i);
      transfer.results[i] = job.result(i);
    }
    transfer.complete.store(true, std::memory_order_release);
  };
  if (!transfer->bus->post(read, finish, transfer.get(), generation)) {
    Serial.print("Could not queue module update. These modules are now in their bootloader:");
    for (size_t i = 0; i < transfer->count; ++i) Serial.printf(" %u", transfer->addresses[i]);
    Serial.println(". Run fwupdate again to install the image.");
    printSkipped();
    return;
  }
  cycleLeft = 0;
  cycleInFlight = false;
  memset(following, 0, sizeof following);
  Serial.printf("Updating %u module(s)\n", unsigned(transfer->count));
  printSkipped();
  moduleUpdate = std::move(transfer);
}

}  // namespace
#endif

// ------------------------------------------------------------ printing ---

static void printStatus(uint8_t addr, const Status &s) {
  char flap[24];
  if (s.flags & F_HOMED) snprintf(flap, sizeof flap, "flap %5.2f", s.flapX100 / 100.0f);
  else                   snprintf(flap, sizeof flap, "not homed ");
  Serial.printf("[%u] %-6s %s  count %7ld  duty %4d%%  I %4u mA (peak %u)  hall %s  enum %d%s\n",
                addr, s.mode < 6 ? MODE_NAMES[s.mode] : "?", flap, (long)s.count, s.duty, s.mA, s.peakmA,
                (s.flags & F_HALL) ? "MAGNET" : "-", (s.flags & F_ENUM) ? 1 : 0,
                (s.flags & F_FRESH) ? "  [default settings]" : "");
}

static void printResult(uint8_t addr, const Status &s) {
  const char *why = s.stop < sizeof(STOP_NAMES) / sizeof(STOP_NAMES[0]) ? STOP_NAMES[s.stop] : "?";
  switch (s.stop) {
    case R_DONE:
      if (s.target != 255) Serial.printf("[%u] at flap %d: showing %.2f, error %+d counts, lead now %d, peak %u mA\n",
                                         addr, s.target, s.flapX100 / 100.0f, s.lastErr, s.lead, s.peakmA);
      else Serial.printf("[%u] move done: error %+d counts, lead now %d, peak %u mA\n", addr, s.lastErr, s.lead, s.peakmA);
      break;
    case R_HOMED:
      Serial.printf("[%u] homed: stopped %+d counts past the hall edge, showing flap %.2f\n", addr, s.aux,
                    s.flapX100 / 100.0f);
      break;
    case T_PASS: case T_NOCOUNTS: case T_FEW: case T_SAMESIGN: case T_BACKWARDS:
      Serial.printf("[%u] %s  (forward %+d, reverse %+d counts)\n", addr, why, s.lastErr, s.aux);
      break;
    default:
      Serial.printf("[%u] stopped: %s\n", addr, why);
      printStatus(addr, s);
  }
}

static void printPlaced(uint8_t a, int position, const Ping &p) {
  Serial.printf("  [%d] position %d in its row  fw %u  uid %08lx-%08lx-%08lx%s\n", a, position, p.fw,
                (unsigned long)p.uid[0], (unsigned long)p.uid[1], (unsigned long)p.uid[2],
                sfctl::hasSaved(a) ? "  (saved settings here)" : "");
}

static void printFound(uint8_t a, const Ping &p) {
  Serial.printf("  [%d] fw %u  uid %08lx-%08lx-%08lx%s\n", a, p.fw, (unsigned long)p.uid[0],
                (unsigned long)p.uid[1], (unsigned long)p.uid[2], sfctl::hasSaved(a) ? "  (saved settings here)" : "");
}

// ------------------------------------------------------------- actions ---

static void followModule(uint8_t addr) {
  following[addr] = true;
  followStart[addr] = millis();
  sfctl::trackMotion(addr);
}

static void follow(uint8_t addr) {
  if (addr != ADDR_BCAST) { followModule(addr); return; }
  for (int a = 1; a <= MAX_ADDR; a++) if (sfctl::known(a)) followModule(a);
}

static bool cycleBusy() {                      // a move for the current cycle is still running
  if (cycleAddr != ADDR_BCAST) return following[cycleAddr];
  for (int a = 1; a <= MAX_ADDR; a++) if (following[a]) return true;
  return false;
}

static void scan(int maxAddr) {
  Serial.printf("scanning 1..%d\n", maxAddr);
  int found = sfctl::scan(maxAddr, printFound);
  for (int addr = 1; addr <= maxAddr; addr++) {
    if (!following[addr] || sfctl::known(addr)) continue;
    following[addr] = false;
    if (cycleAddr == ADDR_BCAST) cycleFailed = true;
    else if (cycleAddr == addr) { cycleLeft = 0; cycleInFlight = false; }
  }
  Serial.printf("%d module%s found%s\n", found, found == 1 ? "" : "s",
                found ? "" : ". Check: 12 V on, A/B not swapped, ESP TX->RX crossed, bridge/adapter powered");
}

// Auto-address the modules over the ENUM chain.
static int place() {
  // Enumeration stops modules and may give an address to a different module.
  memset(following, 0, sizeof following);
  cycleLeft = 0;
  cycleInFlight = cycleFailed = false;
  Serial.println("placing modules (ENUM chain)");
  int n = sfctl::enumerate(printPlaced);
  Serial.printf("%d module%s placed\n", n, n == 1 ? "" : "s");
  if (!n) Serial.println("none placed. Check: 12 V on, A/B not swapped, ESP TX->RX crossed, board 1 pin 5 high (ESP ENUM wire, or the bridge build flashed)");
  return n;
}

static void printInfo() {
  Serial.printf("firmware %s (%s), uptime %lu s\n", SFCTL_VERSION, SFCTL_IDENTITY,
                (unsigned long)(millis() / 1000));
  Serial.printf("Flash %lu bytes, free heap %lu bytes, PSRAM %lu bytes (%lu free)\n",
                (unsigned long)ESP.getFlashChipSize(), (unsigned long)ESP.getFreeHeap(),
                (unsigned long)ESP.getPsramSize(), (unsigned long)ESP.getFreePsram());
}

static void printHelp() {
  Serial.printf("\nSplit-flap controller - modules over RS-485\n"
                "  [addr] <command>   addr = 1..%u or * (all, no replies). No addr = the selected module.\n", MAX_ADDR);
  Serial.print(
    "  a; b; c         several commands at once, e.g.  3 f 1; 1 f 2\n"
    "  ?               this list\n"
    "  info            firmware version, uptime, flash, heap and PSRAM\n"
    "  enum            place the modules: unplaces them all, then gives 1, 2, 3... in chain order (needs board 1 pin 5 high)\n"
#ifndef SFCTL_COOPERATIVE
    "  map <addr> <row> <col>  bind observed UID to an existing cell (restart to apply)\n"
#endif
    "  scan [n]        find modules 1..n (default 8)\n"
    "  use <addr>      select a module\n"
    "  x               STOP ALL (broadcast)\n"
    "  s               status            ping   firmware + unique ID\n"
    "  w [ms]          watch status every ms (default 200; w 0 = off)\n"
    "  test            self-test: short pulses fwd/back, checks encoder\n"
    "  home            run forward to the hall edge\n"
    "  f <n>           go to flap n (forward only, needs home)\n"
    "  cycle [n]       step n flaps one at a time, 1 s apart (x stops). * cycle = all modules together\n"
    "  d <pct>         drive open loop -100..100 (d 0 = stop). Stall guard + 10 s limit\n"
    "  go <counts>     forward by a count     rev [n]  forward n drum revs\n"
    "  z               zero the count (forgets home)\n"
    "  cal [revs]      measure counts/rev from hall edges (default 3 revs), set cpr\n"
    "  here [n]        the drum shows flap n now (default 0): sets foff\n"
    "  id              blink the module's LED fast for 3 s\n"
    "  set <key> <v>   change a setting on the module (cfg lists keys)\n"
    "  cfg             show the module's settings\n"
    "  save            store the module's settings here now. set / here / cal already do this; also keeps the learned lead\n"
    "  forget          delete the stored settings for this address\n"
#ifndef SFCTL_COOPERATIVE
    "  wifi            network status, IP and signal\n"
    "  wifi set <ssid> <pass>  provision Wi-Fi (quote values with spaces)\n"
    "  mqtt            broker settings and connection status\n"
    "  mqtt set <json> configure broker (password is write-only)\n"
    "  fwupdate </path.sfp>  update selected module or * from LittleFS\n"
    "  fwrevert </path.sfp>  explicitly install an older version\n"
    "  fwerase confirm      erase the selected module application\n"
    "  wifi forget     return to Wi-Fi setup\n"
#endif
    "\n");
}

static void handle(const std::string &raw) {
#ifndef SFCTL_COOPERATIVE
  if (moduleUpdate) return;
#endif
  console::Parsed p;
  if (!console::parseLine(raw, cur, ADDR_BCAST, MAX_ADDR, p)) return;
  uint8_t addr = p.addr;
  const std::string &cmd = p.cmd, &rest = p.rest;
  bool hasArg = p.hasArg, explicitAddr = p.explicitAddr;
  long arg = p.arg;
  bool bcast = addr == ADDR_BCAST;
  Status s;
  Frame f;

  manualActivity = cmd != "?" && cmd != "help" && cmd != "info" && cmd != "scan" && cmd != "use" &&
                   cmd != "s" && cmd != "ping" && cmd != "w" && cmd != "cfg" && cmd != "save";
  if (cmd == "?" || cmd == "help") { printHelp(); return; }
  if (cmd == "info") { printInfo(); return; }
#ifndef SFCTL_COOPERATIVE
  if (cmd == "fwupdate" || cmd == "fwrevert") {
    if (rest.empty() || rest.front() != '/' || rest.find(' ') != std::string::npos) {
      Serial.println("Specify an absolute LittleFS path without spaces");
      return;
    }
    startModuleUpdate(addr, rest, cmd == "fwrevert");
    return;
  }
  if (cmd == "fwerase") {
    if (bcast || rest != "confirm") {
      Serial.println("usage: <address> fwerase confirm");
      return;
    }
    Ping ping{};
    if (!sfctl::ping(addr, ping, 1) || !ping.bootloaderVersion || !updateCommand(addr, C_UPDATE_ENTER)) {
      Serial.println("Module did not enter the bootloader");
      return;
    }
    vTaskDelay(pdMS_TO_TICKS(150) + 1);
    Serial.println(updateCommand(addr, C_UPDATE_ERASE) ? "Application erased" : "Erase not acknowledged");
    return;
  }
#endif
  if (cmd == "enum") { place(); for (int a = 1; a <= MAX_ADDR; a++) if (sfctl::known(a)) { cur = a; break; } return; }
#ifndef SFCTL_COOPERATIVE
  if (cmd == "map") {
    unsigned address, row, column;
    char extra;
    if (sscanf(rest.c_str(), "%u %u %u %c", &address, &row, &column, &extra) != 3 ||
        !address || address > MAX_ADDR || !row || row > UINT16_MAX || !column || column > UINT16_MAX) {
      Serial.println("usage: map <address> <row> <column>");
      return;
    }
    Frame reply;
    if (!sfctl::request(address, C_IDENT, reply)) { Serial.println("No module reply"); return; }
    const char *failure = sfctl::web::mapModule(address, row, column);
    Serial.println(failure ? failure : "UID mapping saved; restart to apply");
    return;
  }
#endif
  if (cmd == "scan") { scan(constrain(hasArg ? arg : 8L, 1, MAX_ADDR)); return; }
  if (cmd == "use")  { if (hasArg) cur = constrain(arg, 1, MAX_ADDR); Serial.printf("selected module %u\n", cur); return; }
  if (cmd == "x" && !explicitAddr) addr = ADDR_BCAST, bcast = true;
  if (cmd == "w")    { watchMs = hasArg ? arg : (watchMs ? 0 : 200); if (!bcast) cur = addr; Serial.printf("watch %s\n", watchMs ? "on" : "off"); return; }

  if (cmd == "s") {
    if (bcast) { for (int a = 1; a <= MAX_ADDR; a++) if (sfctl::known(a) && sfctl::getStatus(a, s)) printStatus(a, s); return; }
    if (sfctl::getStatus(addr, s)) { printStatus(addr, s); if (s.stop != R_NONE) printResult(addr, s); }
    else Serial.printf("[%u] no reply\n", addr);
    return;
  }
  if (cmd == "ping") {
    if (bcast) { Serial.println("ping needs an address"); return; }
    Ping pg;
    if (sfctl::ping(addr, pg)) {
      Serial.printf("[%u] fw %u  uid %08lx-%08lx-%08lx\n", addr, pg.fw, (unsigned long)pg.uid[0], (unsigned long)pg.uid[1], (unsigned long)pg.uid[2]);
      if (pg.bootloaderVersion)
        Serial.printf("     app %lu boot %u chip 0x%04x revision %u\n",
                      (unsigned long)pg.applicationVersion, pg.bootloaderVersion, pg.chip, pg.revision);
    } else Serial.printf("[%u] no reply\n", addr);
    return;
  }

  // a module that has reset gets its saved settings back before the command reaches it
  // and nothing moves on compiled defaults while that push is incomplete
  if (cmd != "x" && cmd != "forget" && !sfctl::restoreIfReset(addr)) {
    Serial.printf("[%s] stored settings not fully pushed yet (bus errors): command not sent, try again\n",
                  bcast ? "*" : std::to_string(addr).c_str());
    return;
  }

  if (cmd == "cal" || cmd == "here") {
    if (bcast) { Serial.println("needs one module"); return; }
    if (cmd == "cal") sfctl::calibrate(addr, hasArg ? constrain(arg, 1, 32) : 3);
    else sfctl::markHere(addr, hasArg ? arg : 0);
    return;
  }

  // commands that answer with a status, some of which start motion
  uint8_t c = 0, payload[8]; uint8_t n = 0; bool motion = false;
  if      (cmd == "x")    c = C_STOP;
  else if (cmd == "home") { c = C_HOME; motion = true; }
  else if (cmd == "test") { c = C_TEST; motion = true; }
  else if (cmd == "z")    c = C_ZERO;
  else if (cmd == "id")   c = C_IDENT;
  else if (cmd == "f")    { if (!hasArg) { Serial.println("usage: f <flap>"); return; } c = C_FLAP; payload[0] = (uint8_t)arg; n = 1; motion = true; }
  else if (cmd == "d")    { if (!hasArg) { Serial.println("usage: d <pct>"); return; } c = C_DRIVE; payload[0] = (uint8_t)(int8_t)constrain(arg, -100, 100); n = 1; motion = arg != 0; }
  else if (cmd == "go")   { int32_t v = arg; c = C_MOVE; memcpy(payload, &v, 4); n = 4; motion = true; }
  else if (cmd == "rev")  { int16_t v = hasArg ? arg : 1; c = C_REV; memcpy(payload, &v, 2); n = 2; motion = true; }
  else if (cmd == "set") {
    size_t sp2 = rest.find(' ');
    std::string key = sp2 == std::string::npos ? rest : rest.substr(0, sp2);
    int k = -1;
    for (int i = 0; i < K_COUNT; i++) if (key == KEY_NAMES[i]) k = i;
    if (k < 0 || sp2 == std::string::npos) { Serial.println("usage: set <key> <value>   (cfg lists the keys)"); return; }
    SetMsg m = { (uint8_t)k, (int32_t)console::toInt(rest.substr(sp2 + 1)) };
    c = C_SET; memcpy(payload, &m, sizeof m); n = sizeof m;
  }
  else if (cmd == "cfg" || cmd == "save") {
    if (bcast) { Serial.println("needs an address"); return; }
    int32_t v[K_COUNT];
    if (!sfctl::getCfg(addr, v)) { Serial.printf("[%u] no reply\n", addr); return; }
    if (cmd == "save") {
      if (sfctl::storeSettings(addr, v)) Serial.printf("[%u] settings saved on the ESP32\n", addr);
    }
    for (int i = 0; i < K_COUNT; i++)
      Serial.printf("  %-6s %7ld   %s%s\n", KEY_NAMES[i], (long)v[i], KEY_HELP[i], v[i] != KEY_DEFAULTS[i] ? "  *" : "");
    return;
  }
  else if (cmd == "forget") {
    if (bcast) { Serial.println("needs an address"); return; }
    if (sfctl::forget(addr))
      Serial.printf("[%u] stored settings deleted (module keeps its current ones until reset)\n", addr);
    return;
  }
  else if (cmd == "cycle") {
    if (bcast) {                               // all known modules step to the same flap together
      int first = 0, count = 0;
      for (int a = 1; a <= MAX_ADDR; a++) {
        if (!sfctl::known(a)) continue;
        if (!sfctl::getStatus(a, s)) { Serial.printf("[%d] no reply\n", a); return; }
        if (!(s.flags & F_HOMED)) { Serial.printf("[%d] not homed, run home first\n", a); return; }
        if (!first) {
          int32_t v[K_COUNT];
          if (!sfctl::getCfg(a, v)) { Serial.printf("[%d] no reply\n", a); return; }
          first = a; cycleFlaps = v[K_FLAPS];
          cycleNext = (lroundf(s.flapX100 / 100.0f) + 1) % cycleFlaps;
        }
        count++;
      }
      if (!count) { Serial.println("no modules known (scan first)"); return; }
      cycleAddr = ADDR_BCAST; cycleFailed = cycleInFlight = false;
      cycleLeft = hasArg ? arg : cycleFlaps;
      cycleAt = millis();
      Serial.printf("[*] cycling %d modules, %d flaps, 1 s each, from flap %d of module %d (x stops)\n",
                    count, cycleLeft, cycleNext, first);
      return;
    }
    int32_t v[K_COUNT];
    if (!sfctl::getCfg(addr, v) || !sfctl::getStatus(addr, s)) { Serial.printf("[%u] no reply\n", addr); return; }
    if (!(s.flags & F_HOMED)) { Serial.printf("[%u] not homed, run home first\n", addr); return; }
    cycleAddr = addr; cycleFlaps = v[K_FLAPS]; cycleInFlight = false;
    cycleLeft = hasArg ? arg : cycleFlaps;
    cycleNext = (lroundf(s.flapX100 / 100.0f) + 1) % cycleFlaps;
    cycleAt = millis();
    Serial.printf("[%u] cycling %d flaps, 1 s each (x stops)\n", addr, cycleLeft);
    return;
  }
  else { Serial.printf("unknown command '%s' (? for help)\n", cmd.c_str()); return; }

  if (cmd == "x") { cycleLeft = 0; cycleInFlight = false; }
  if (bcast) {
    sfctl::request(addr, c, f, payload, n);
    Serial.printf("[*] sent %s\n", cmd.c_str());
    if (c == C_SET)
      for (int a = 1; a <= MAX_ADDR; a++)
        if (sfctl::known(a) && !sfctl::autoSave(a)) Serial.printf("[%d] not stored here: run '%d save'\n", a, a);
    if (motion) follow(addr);
    return;
  }
  if (!sfctl::getStatus(addr, s, c, payload, n)) { Serial.printf("[%u] no reply\n", addr); return; }
  if (c == C_FLAP && s.stop == R_NOTHOMED) { printResult(addr, s); return; }
  if (motion) follow(addr);
  else if (c == C_SET || c == C_STOP || c == C_ZERO || c == C_IDENT) printStatus(addr, s);
  if (c == C_SET && sfctl::autoSave(addr)) Serial.printf("[%u] saved\n", addr);
}

#ifndef SFCTL_COOPERATIVE
static sfctl::NetworkConsole networkConsole;
#endif

static void serviceInput() {
  static std::string line;
  // Allow a complete MQTT profile, including JSON escaping of credentials.
  constexpr size_t MAX_LINE = 768;
  static uint16_t overflow = 0;
  static std::vector<std::string> commands;
  static size_t nextCommand = 0;
  if (nextCommand < commands.size()) {
    handle(commands[nextCommand++]);
    return;
  }

  bool delivered = false;
  auto text = [&](uint8_t ch) {
    if (ch == '\r' || ch == '\n') {
      if (overflow) Serial.println("console line too long; input discarded");
      else if (!line.empty()
#ifndef SFCTL_COOPERATIVE
               && !sfctl::NetworkConsole::command(line) && !sfctl::ha::console(line)
#endif
      ) {
        commands = console::splitCommands(line);
        nextCommand = 0;
      }
      delivered = overflow || !line.empty();
      line.clear();
      overflow = false;
    } else if (ch == 0x08 || ch == 0x7f) {
      if (overflow) --overflow;
      else if (!line.empty()) {
        size_t start = line.size() - 1;
        while (start && (static_cast<unsigned char>(line[start]) & 0xc0) == 0x80) --start;
        line.resize(start);
      }
    } else if (ch >= 0x20) {
      if (line.size() < MAX_LINE) line += static_cast<char>(ch);
      else if (overflow < UINT16_MAX) ++overflow;
    }
  };
  while (Serial.available() && !delivered) {
#ifdef SFCTL_COOPERATIVE
    text(Serial.read());
#else
    networkConsole.feed(Serial.read(), line.empty() && !overflow, text);
#endif
  }
}

static void serviceMotion(uint32_t now, uint8_t addr, const Status &status) {
  if (addr && following[addr] && status.mode == M_IDLE) {
    following[addr] = false;
    printResult(addr, status);
    if (addr == cycleAddr && cycleLeft > 0 && cycleInFlight) {
      cycleInFlight = false;
      if (status.stop == R_DONE && --cycleLeft > 0) cycleAt = now + 1000;
      else cycleLeft = 0;
    }
    if (cycleAddr == ADDR_BCAST && cycleLeft > 0 && status.stop != R_DONE) cycleFailed = true;
  }
  for (int a = 1; a <= MAX_ADDR; a++) {
    if (!following[a] || now - followStart[a] <= FOLLOW_MAX_MS) continue;
    following[a] = false;
    Serial.printf("[%d] still moving after 30 s, stopped following\n", a);
    if (a == cycleAddr) cycleLeft = 0;
    else if (cycleAddr == ADDR_BCAST) cycleFailed = true;
  }

  if (cycleAddr == ADDR_BCAST && cycleLeft > 0 && cycleInFlight && !cycleBusy()) {
    cycleInFlight = false;
    if (cycleFailed) { Serial.println("[*] a module stopped short, cycle stopped"); cycleLeft = 0; }
    else if (--cycleLeft > 0) cycleAt = now + 1000;
  }
  if (cycleLeft <= 0 || cycleInFlight || cycleBusy() || (int32_t)(now - cycleAt) < 0) return;

  const uint8_t flap = cycleNext;
  cycleNext = (cycleNext + 1) % cycleFlaps;
  bool sent;
  if (cycleAddr == ADDR_BCAST) {
    Frame reply;
    sent = sfctl::request(ADDR_BCAST, C_FLAP, reply, &flap, 1);
  } else {
    Status reply;
    sent = sfctl::getStatus(cycleAddr, reply, C_FLAP, &flap, 1);
  }
  if (!sent) { Serial.printf("[%u] no reply, cycle stopped\n", cycleAddr); cycleLeft = 0; return; }
  follow(cycleAddr);
  cycleInFlight = true;
}

static void serviceWatch(uint32_t now) {
  if (sfctl::busPowered() && watchMs && now - lastWatch >= watchMs) {
    lastWatch = now;
    Status status;
    if (sfctl::getStatus(cur, status)) printStatus(cur, status);
    else Serial.printf("[%u] no reply\n", cur);
  }
}

#ifndef SFCTL_COOPERATIVE
static uint8_t panelModule = 0;

static void publishPanel(sfctl::Runtime &runtime) {
  static uint32_t last = 0;
  const uint32_t now = millis();
  if (now - last < 100) return;
  last = now;
  sfctl::carrier::Modules summary;
  if (sfctl::busPowered()) {
    for (unsigned address = 1; address <= MAX_ADDR; ++address) {
      const auto *item = sfctl::module(address);
      if (!item->known) continue;
      ++summary.found;
      summary.homed += item->hasStatus && (item->status.flags & F_HOMED);
      if (!item->hasStatus) continue;
      const auto reason = item->status.stop;
      summary.faulted += reason == R_STALL || reason == R_NOHALL || reason == R_TIMEOUT ||
                         reason == R_OVERCURRENT || now - item->lastSeen > 10000;
    }
    if (sfctl::known(panelModule)) {
      summary.selected = panelModule;
      summary.row = runtime.rowForAddress(panelModule);
    }
  }
  sfctl::carrier::publishModules(summary);
}

static void panelAction(sfctl::carrier::Action action) {
  using sfctl::carrier::Action;
  if (action == Action::none || action == Action::clearError) return;
  if (action == Action::setup || action == Action::reset) {
    const bool queued = action == Action::setup ? sfctl::network::startSetup() : sfctl::network::forget();
    sfctl::carrier::message(queued ? "Starting Wi-Fi setup" : "Wi-Fi task busy");
    return;
  }
  if (!sfctl::busPowered()) { sfctl::carrier::message("Display off"); return; }
  if (action == Action::stop) { handle("x"); return; }
  if (action == Action::scan) { scan(MAX_ADDR); return; }
  if (action == Action::home) { handle("* home"); return; }
  if (action == Action::cycle) {
    if (cycleLeft || cycleInFlight) handle("x");
    else handle("* cycle");
    return;
  }
  if (action == Action::nextModule) {
    for (unsigned i = 0; i < MAX_ADDR; ++i) {
      panelModule = panelModule % MAX_ADDR + 1;
      if (sfctl::known(panelModule)) return;
    }
    panelModule = 0;
    return;
  }
  if (!sfctl::known(panelModule)) { sfctl::carrier::message("Select a module"); return; }
  Status status{};
  int32_t settings[K_COUNT];
  if (!sfctl::getStatus(panelModule, status) || !sfctl::getCfg(panelModule, settings)) {
    sfctl::carrier::message("No module reply");
    return;
  }
  if (!(status.flags & F_HOMED) || status.mode != M_IDLE || settings[K_FLAPS] <= 0) {
    sfctl::carrier::message("Home and wait first");
    return;
  }
  const int next = (lroundf(status.flapX100 / 100.0f) + 1) % settings[K_FLAPS];
  handle(std::to_string(panelModule) + " f " + std::to_string(next));
}

#ifdef SFCTL_PROFILE_LOOP
static std::atomic<uint32_t> loopMaxUs{0};

static void reportLoopTime(uint32_t now) {
  static uint32_t last = now;
  if (now - last < 5000) return;
  last = now;
  Serial.printf("loop max: %lu us\n", (unsigned long)loopMaxUs.exchange(0));
}
#endif

namespace sfctl {

void runConsole(void *context) {
  auto &runtime = *static_cast<Runtime *>(context);
  bool placePending = true, homePending = false;
  uint32_t placedPower = busPowerGeneration(), homedLosses = 0, retryHomeAt = 0;

  for (;;) {
    networkConsole.service();
    if (moduleUpdate) {
      runtime.cancelCommit();
      if (!moduleUpdate->complete.load(std::memory_order_acquire)) {
        vTaskDelay(1);
        continue;
      }
      for (size_t i = 0; i < moduleUpdate->count; ++i) {
        const auto outcome = moduleUpdate->outcomes[i];
        // The module's result is only meaningful when it answered (installed or rejected).
        if (outcome == UpdateJob::Outcome::committed || outcome == UpdateJob::Outcome::rejected)
          Serial.printf("[%u] update %s (module result: %s)\n", moduleUpdate->addresses[i],
                        outcomeName(outcome), resultName(moduleUpdate->results[i]));
        else
          Serial.printf("[%u] update %s\n", moduleUpdate->addresses[i], outcomeName(outcome));
      }
      moduleUpdate.reset();
      placePending = true;
    }
    manualActivity = false;
    const uint32_t powerGeneration = busPowerGeneration();
    if (!busPowered() || powerGeneration != placedPower) {
      runtime.powerRecovery.store(true);
      runtime.cancelCommit();
      placePending = true;
      homePending = false;
      cycleLeft = 0;
      cycleInFlight = false;
      memset(following, 0, sizeof following);
      if (calibrating()) serviceCalibration(true);
    }
    if (placePending && busPowered()) {
      const auto losses = carrier::snapshot().losses;
      const int count = place();
      if (powerGeneration != busPowerGeneration() || !busPowered()) continue;
      placedPower = powerGeneration;
      placePending = false;
      for (int a = 1; a <= MAX_ADDR; ++a) if (known(a)) { cur = a; break; }
      Serial.printf("selected module %u\n", cur);
      homePending = count && losses != homedLosses;
      homedLosses = losses;
      retryHomeAt = millis();
      runtime.powerRecovery.store(homePending);
    }
    if (homePending && int32_t(millis() - retryHomeAt) >= 0) {
      Frame reply;
      retryHomeAt = millis() + 250;
      if (restoreIfReset(ADDR_BCAST) && request(ADDR_BCAST, C_HOME, reply)) {
        follow(ADDR_BCAST);
        homePending = false;
        runtime.powerRecovery.store(false);
      }
    }
    publishPanel(runtime);
    if (!sfctl::calibrating()) {
      serviceInput();
      if (moduleUpdate) continue;
      if (!sfctl::calibrating()) {
        panelAction(carrier::nextAction());
        bool stopCycle = false;
        if (ha::serviceConsole(runtime, stopCycle)) manualActivity = true;
        if (stopCycle) { cycleLeft = 0; cycleInFlight = false; }
        if (web::serviceConsole()) manualActivity = true;
      }
    }
    if (manualActivity) {
      runtime.cancelCommit();
      if (homePending) {
        homePending = false;
        runtime.powerRecovery.store(false);
      }
    }
    const uint32_t now = millis();
#ifdef SFCTL_PROFILE_LOOP
    reportLoopTime(now);
#endif
    if (sfctl::calibrating()) {
      const auto action = carrier::nextAction();
      bool abort = action == carrier::Action::stop;
      if (action == carrier::Action::setup || action == carrier::Action::reset) panelAction(action);
      else if (action != carrier::Action::none && !abort) carrier::message("Calibration active");
      while (Serial.available() && !abort)
        networkConsole.feed(Serial.read(), true, [&](uint8_t byte) { abort = tolower(byte) == 'x'; });
      sfctl::serviceCalibration(abort);
    } else {
      Status status{};
      const uint8_t addr = busPowered() ? sfctl::pollStatus(status) : 0;
      serviceMotion(now, addr, status);
      bool consoleBusy = cycleLeft > 0;
      for (int a = 1; a <= MAX_ADDR && !consoleBusy; a++) consoleBusy = following[a];
      runtime.serviceCommit(millis(), addr, status, consoleBusy);
      serviceWatch(now);
    }
    vTaskDelay(1);
  }
}

bool startConsole(Runtime &runtime) {
  Serial.println("\n=== Split-flap controller (modules over RS-485) ===  ? for commands");
  printInfo();
  if (xTaskCreate(runConsole, "sfconsole", 6144, &runtime, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  Serial.println("could not start the console task");
  return false;
}

#ifdef SFCTL_PROFILE_LOOP
void consoleLoopUs(uint32_t elapsed) {
  uint32_t maximum = loopMaxUs.load();
  while (elapsed > maximum && !loopMaxUs.compare_exchange_weak(maximum, elapsed)) {}
}
#endif

}  // namespace sfctl
#else
namespace sfctl {

bool beginBench(HardwareSerial &bus, Pins pins) {
  Serial.begin(115200);
  if (!begin(bus, pins)) return false;
  Serial.println("\n=== Split-flap controller (modules over RS-485) ===  ? for commands");
  place();
  for (int addr = 1; addr <= MAX_ADDR; ++addr)
    if (known(addr)) { cur = addr; break; }
  Serial.printf("selected module %u\n", cur);
  return true;
}

void serviceBench() {
  serviceBus();
  if (!calibrating()) serviceInput();
  if (calibrating()) {
    bool abort = false;
    while (Serial.available() && !abort) abort = tolower(Serial.read()) == 'x';
    serviceCalibration(abort);
    return;
  }
  Status status{};
  const uint8_t address = busPowered() ? pollStatus(status) : 0;
  const auto now = millis();
  serviceMotion(now, address, status);
  serviceWatch(now);
}

}  // namespace sfctl
#endif
