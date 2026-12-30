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
#include "console_io.h"
#ifndef SFCTL_COOPERATIVE
#include <freertos/task.h>
#include "board_services.h"
#include "network_console.h"
#include "module_fw.h"
#include "runtime.h"
#include "web.h"
#else
#include "bench.h"
#endif
#include "version.h"
#include <atomic>   // cycleRunning; also the loop-time profile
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
static int      cycleStep = 1;                 // flaps per step
static uint32_t cycleGap = 1000;               // ms between one step ending and the next starting
static const int CYCLE_FOREVER = INT32_MAX;    // the web UI's cycle: until stopped
static uint32_t cycleAt = 0;
static bool     cycleHoming = false;           // the web cycle's opening home is still running
static int      cycleTarget = -1;              // the flap the last all-module step sent
static std::atomic<bool> cycleRunning{false};  // cycleLeft > 0, for the web task (cycling())
#ifndef SFCTL_COOPERATIVE
static sfctl::Runtime *cycleRuntime = nullptr; // to pause the app while a web cycle runs
#endif
static bool     cycleInFlight = false;
static bool     manualActivity = false;
static bool     cycleFailed = false;           // cycleAddr == ADDR_BCAST: some module stopped short


// ------------------------------------------------------------ printing ---

static void printStatus(uint8_t addr, const Status &s) {
  char flap[24];
  if (s.flags & F_HOMED) snprintf(flap, sizeof flap, "flap %5.2f", s.flapX100 / 100.0f);
  else                   snprintf(flap, sizeof flap, "not homed ");
  Console.printf("[%u] %-6s %s  count %7ld  duty %4d%%  I %4u mA (peak %u)  hall %s  enum %d%s\n",
                addr, s.mode < sizeof MODE_NAMES / sizeof MODE_NAMES[0] ? MODE_NAMES[s.mode] : "?", flap, (long)s.count, s.duty, s.mA, s.peakmA,
                (s.flags & F_HALL) ? "MAGNET" : "-", (s.flags & F_ENUM) ? 1 : 0,
                (s.flags & F_FRESH) ? "  [default settings]" : "");
}

static void printResult(uint8_t addr, const Status &s) {
  const char *why = s.stop < sizeof(STOP_NAMES) / sizeof(STOP_NAMES[0]) ? STOP_NAMES[s.stop] : "?";
  switch (s.stop) {
    case R_DONE:
      if (s.target != 255) Console.printf("[%u] at flap %d: showing %.2f, error %+d counts, lead now %d, peak %u mA\n",
                                         addr, s.target, s.flapX100 / 100.0f, s.lastErr, s.lead, s.peakmA);
      else Console.printf("[%u] move done: error %+d counts, lead now %d, peak %u mA\n", addr, s.lastErr, s.lead, s.peakmA);
      break;
    case R_HOMED:
      Console.printf("[%u] homed: stopped %+d counts past the hall edge, showing flap %.2f\n", addr, s.aux,
                    s.flapX100 / 100.0f);
      break;
    case T_PASS: case T_NOCOUNTS: case T_FEW: case T_SAMESIGN: case T_BACKWARDS:
      Console.printf("[%u] %s  (forward %+d, reverse %+d counts)\n", addr, why, s.lastErr, s.aux);
      break;
    default:
      Console.printf("[%u] stopped: %s\n", addr, why);
      printStatus(addr, s);
  }
}

static void printPlaced(uint8_t a, int position, const Ping &p) {
  Console.printf("  [%d] position %d in its row  fw %u  uid %08lx-%08lx-%08lx%s\n", a, position, p.fw,
                (unsigned long)p.uid[0], (unsigned long)p.uid[1], (unsigned long)p.uid[2],
                sfctl::hasSaved(a) ? "  (saved settings here)" : "");
}

static void printFound(uint8_t a, const Ping &p) {
  Console.printf("  [%d] fw %u  uid %08lx-%08lx-%08lx%s\n", a, p.fw, (unsigned long)p.uid[0],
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
  Console.printf("scanning 1..%d\n", maxAddr);
  int found = sfctl::scan(maxAddr, printFound);
  for (int addr = 1; addr <= maxAddr; addr++) {
    if (!following[addr] || sfctl::known(addr)) continue;
    following[addr] = false;
    if (cycleAddr == ADDR_BCAST) cycleFailed = true;
    else if (cycleAddr == addr) { cycleLeft = 0; cycleInFlight = false; }
  }
  Console.printf("%d module%s found%s\n", found, found == 1 ? "" : "s",
                found ? "" : ". Check: 12 V on, A/B not swapped, ESP TX->RX crossed, bridge/adapter powered");
}

// Auto-address the modules over the ENUM chain.
static int place() {
  // Enumeration stops modules and may give an address to a different module.
  memset(following, 0, sizeof following);
  cycleLeft = 0;
  cycleInFlight = cycleFailed = false;
  Console.println("placing modules (ENUM chain)");
  int n = sfctl::enumerate(printPlaced);
  Console.printf("%d module%s placed\n", n, n == 1 ? "" : "s");
  if (!n) Console.println("none placed. Check: 12 V on, A/B not swapped, ESP TX->RX crossed, board 1 pin 5 high (ESP ENUM wire, or the bridge build flashed)");
  return n;
}

namespace sfctl {

// Places every module, then homes each one that reports not homed: a module plugged in (or reset) since the
// last placement can't take a move until it has homed. Modules that were already homed stay where they are.
// The web UI's flap cycle: home every module, then step them all together by 'step' flaps, 'intervalMs' after
// each step ends, until stopped (Stop all, x, or a module stopping short). The app is paused for it.
const char *startCycle(int step, uint32_t intervalMs) {
  if (step < 1 || step > 51 || intervalMs > 600000) return "Step 1 to 51 flaps, interval up to 600 s";
  if (!busPowered()) return "Display off";
  // Every module gets the same absolute flap, so every drum must have the same number of flaps.
  int flaps = 0, count = 0;
  for (int a = 1; a <= MAX_ADDR; ++a) {
    if (!known(a)) continue;
    int32_t v[K_COUNT];
    if (!restoreIfReset(a) || !getCfg(a, v)) return "A module didn't answer; try again";
    if (v[K_FLAPS] < 2) return "A module reports no flaps";
    if (flaps && v[K_FLAPS] != flaps) return "The drums have different numbers of flaps";
    flaps = v[K_FLAPS];
    ++count;
  }
  if (!count) return "No modules found";
  if (step >= flaps) return "Flaps per step must be less than the flaps on a drum";
#ifndef SFCTL_COOPERATIVE
  // The app would fight the cycle. (A web or console request is manual activity, which also cancels the
  // display commit in progress.)
  if (cycleRuntime) cycleRuntime->pauseAutomaticUpdates(true);
#endif
  // Home each module with an acknowledged, addressed command: a module that missed a broadcast could
  // otherwise pass on a stale status from an earlier home.
  for (int a = 1; a <= MAX_ADDR; ++a) {
    if (!known(a)) continue;
    Status ack;
    if (startMotor(a, C_HOME, ack) == Start::failed) return "A module didn't acknowledge home; try again";
    followModule(a);                               // the first step waits until every module has homed
  }
  cycleAddr = ADDR_BCAST;
  cycleFlaps = flaps;
  cycleStep = step;
  cycleGap = intervalMs;
  cycleNext = 0;                                   // set from where the modules settle after homing
  cycleLeft = CYCLE_FOREVER;
  cycleFailed = cycleInFlight = false;
  cycleHoming = true;                              // the first step waits for every module to home
  cycleRunning.store(true);
  Console.printf("[*] cycle: home, then %d flap%s every step, %lu ms apart (x or Stop all stops)\n", step,
                 step == 1 ? "" : "s", (unsigned long)intervalMs);
  return nullptr;
}

bool stopCycle() {
  cycleLeft = 0;
  cycleInFlight = cycleHoming = false;
  cycleRunning.store(false);
  Frame reply;
  return request(ADDR_BCAST, C_STOP, reply);    // false: the stop didn't go out
}

bool cycling() { return cycleRunning.load(); }   // any task

int placeModules() {
  const int count = place();
  for (int a = 1; a <= MAX_ADDR; ++a) if (known(a)) { cur = a; break; }   // addresses may have moved
  for (int a = 1; a <= MAX_ADDR; ++a) {
    Status status{};
    if (!known(a) || !getStatus(a, status) || (status.flags & F_HOMED)) continue;
    if (!restoreIfReset(a) || startMotor(a, C_HOME, status) == Start::failed) continue;
    Console.printf("[%d] homing (new or reset since the last placement)\n", a);
    follow(a);
  }
  return count;
}

}  // namespace sfctl

static void printInfo() {
  Console.printf("firmware %s (%s), uptime %lu s\n", SFCTL_VERSION, SFCTL_IDENTITY,
                (unsigned long)(millis() / 1000));
#ifndef SFCTL_COOPERATIVE   // the native bench build has no ESP32 runtime
  Console.printf("Flash %lu bytes, free heap %lu bytes, PSRAM %lu bytes (%lu free)\n",
                (unsigned long)ESP.getFlashChipSize(), (unsigned long)ESP.getFreeHeap(),
                (unsigned long)ESP.getPsramSize(), (unsigned long)ESP.getFreePsram());
  sfctl::carrier::printBoard();
#endif
}

static void printHelp() {
  Console.printf("\nSplit-flap controller - modules over RS-485\n"
                "  [addr] <command>   addr = 1..%u or * (all, no replies). No addr = the selected module.\n", MAX_ADDR);
  Console.print(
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
    "  fwlist          module images held in /modules\n"
    "  fwupdate <image>  update the selected module, or * for all it fits (name from fwlist or a path)\n"
    "  fwrevert <image>  explicitly install an older version\n"
    "  fwerase confirm   erase the selected module's application\n"
    "  wifi forget     return to Wi-Fi setup\n"
    "  radio on|off    start Wi-Fi at boot, or never (restart to apply)\n"
    "  power [on|off|cycle]  module power (controller-direct and controller-mini)\n"
    "  limit [on|off]  limit how many motors start at once (controller-direct and controller-mini)\n"
#endif
    "\n");
}

static void handle(const std::string &raw) {
#ifndef SFCTL_COOPERATIVE
  if (sfctl::modulefw::transferring()) return;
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
                   cmd != "s" && cmd != "ping" && cmd != "w" && cmd != "cfg" && cmd != "save" &&
                   cmd != "limit" && !(cmd == "power" && rest.empty());
  if (cmd == "?" || cmd == "help") { printHelp(); return; }
  if (cmd == "info") { printInfo(); return; }
#ifndef SFCTL_COOPERATIVE
  if (cmd == "fwupdate" || cmd == "fwrevert") {
    if (rest.empty() || rest.find(' ') != std::string::npos) {
      Console.println("usage: [addr|*] fwupdate <image>   (a name from fwlist, or an absolute LittleFS path)");
      return;
    }
    const char *why = sfctl::modulefw::queue(rest.c_str(), addr, cmd == "fwrevert");
    Console.println(why ? why : "Update queued");
    return;
  }
  if (cmd == "fwerase") {
    if (bcast || rest != "confirm") {
      Console.println("usage: <address> fwerase confirm");
      return;
    }
    const char *why = sfctl::modulefw::erase(addr);
    Console.println(why ? why : "Application erased");
    return;
  }
  if (cmd == "power") {
    using sfctl::carrier::PowerCommand;
    if (rest.empty()) { sfctl::carrier::printBoard(); return; }
    const auto command = rest == "on" ? PowerCommand::on : rest == "off" ? PowerCommand::off
                         : rest == "cycle" ? PowerCommand::cycle : PowerCommand::none;
    if (command == PowerCommand::none) { Console.println("usage: power [on|off|cycle]"); return; }
    if (sfctl::modulefw::busy()) { Console.println("A module update is running"); return; }
    const char *why = sfctl::carrier::modulePower(command);
    Console.println(why ? why : "Module power requested");
    return;
  }
  if (cmd == "limit") {
    if (!rest.empty() && rest != "on" && rest != "off") { Console.println("usage: limit [on|off]"); return; }
    const char *why = rest.empty() ? nullptr : sfctl::carrier::setMotorLimit(rest == "on");
    if (why) Console.println(why);
    else sfctl::carrier::printMotorLimit();
    return;
  }
  if (cmd == "fwlist") {
    sfctl::modulefw::Image images[16];
    const size_t count = sfctl::modulefw::images(images, 16);
    if (!count) Console.println("No module images in /modules");
    for (size_t i = 0; i < count; ++i)
      Console.printf("  %-31s %6lu bytes  version %lu  chip 0x%04x  revision %u\n", images[i].name,
                    (unsigned long)images[i].size, (unsigned long)images[i].version, images[i].chip, images[i].revision);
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
      Console.println("usage: map <address> <row> <column>");
      return;
    }
    // mapModule() pings the module for its UID; no identify here, since identify turns the drum.
    const char *failure = sfctl::web::mapModule(address, row, column);
    Console.println(failure ? failure : "UID mapping saved; restart to apply");
    return;
  }
#endif
  if (cmd == "scan") { scan(constrain(hasArg ? arg : 8L, 1, MAX_ADDR)); return; }
  if (cmd == "use")  { if (hasArg) cur = constrain(arg, 1, MAX_ADDR); Console.printf("selected module %u\n", cur); return; }
  if (cmd == "x" && !explicitAddr) addr = ADDR_BCAST, bcast = true;
  if (cmd == "w")    { watchMs = hasArg ? arg : (watchMs ? 0 : 200); if (!bcast) cur = addr; Console.printf("watch %s\n", watchMs ? "on" : "off"); return; }

  if (cmd == "s") {
    if (bcast) { for (int a = 1; a <= MAX_ADDR; a++) if (sfctl::known(a) && sfctl::getStatus(a, s)) printStatus(a, s); return; }
    if (sfctl::getStatus(addr, s)) { printStatus(addr, s); if (s.stop != R_NONE) printResult(addr, s); }
    else Console.printf("[%u] no reply\n", addr);
    return;
  }
  if (cmd == "ping") {
    if (bcast) { Console.println("ping needs an address"); return; }
    Ping pg;
    if (sfctl::ping(addr, pg)) {
      Console.printf("[%u] fw %u  uid %08lx-%08lx-%08lx\n", addr, pg.fw, (unsigned long)pg.uid[0], (unsigned long)pg.uid[1], (unsigned long)pg.uid[2]);
      if (pg.bootloaderVersion)
        Console.printf("     app %lu boot %u chip 0x%04x revision %u\n",
                      (unsigned long)pg.applicationVersion, pg.bootloaderVersion, pg.chip, pg.revision);
    } else Console.printf("[%u] no reply\n", addr);
    return;
  }

  // a module that has reset gets its saved settings back before the command reaches it
  // and nothing moves on compiled defaults while that push is incomplete
  if (cmd != "x" && cmd != "forget" && !sfctl::restoreIfReset(addr)) {
    Console.printf("[%s] stored settings not fully pushed yet (bus errors): command not sent, try again\n",
                  bcast ? "*" : std::to_string(addr).c_str());
    return;
  }

  if (cmd == "cal" || cmd == "here") {
    if (bcast) { Console.println("needs one module"); return; }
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
  else if (cmd == "f")    { if (!hasArg) { Console.println("usage: f <flap>"); return; } c = C_FLAP; payload[0] = (uint8_t)arg; n = 1; motion = true; }
  else if (cmd == "d")    { if (!hasArg) { Console.println("usage: d <pct>"); return; } c = C_DRIVE; payload[0] = (uint8_t)(int8_t)constrain(arg, -100, 100); n = 1; motion = arg != 0; }
  else if (cmd == "go")   { int32_t v = arg; c = C_MOVE; memcpy(payload, &v, 4); n = 4; motion = true; }
  else if (cmd == "rev")  { int16_t v = hasArg ? arg : 1; c = C_REV; memcpy(payload, &v, 2); n = 2; motion = true; }
  else if (cmd == "set") {
    size_t sp2 = rest.find(' ');
    std::string key = sp2 == std::string::npos ? rest : rest.substr(0, sp2);
    int k = -1;
    for (int i = 0; i < K_COUNT; i++) if (key == KEY_NAMES[i]) k = i;
    if (k < 0 || sp2 == std::string::npos) { Console.println("usage: set <key> <value>   (cfg lists the keys)"); return; }
    SetMsg m = { (uint8_t)k, (int32_t)console::toInt(rest.substr(sp2 + 1)) };
    c = C_SET; memcpy(payload, &m, sizeof m); n = sizeof m;
  }
  else if (cmd == "cfg" || cmd == "save") {
    if (bcast) { Console.println("needs an address"); return; }
    int32_t v[K_COUNT];
    if (!sfctl::getCfg(addr, v)) { Console.printf("[%u] no reply\n", addr); return; }
    if (cmd == "save") {
      if (sfctl::storeSettings(addr, v)) Console.printf("[%u] settings saved on the ESP32\n", addr);
    }
    for (int i = 0; i < K_COUNT; i++)
      Console.printf("  %-6s %7ld   %s%s\n", KEY_NAMES[i], (long)v[i], KEY_HELP[i], v[i] != KEY_DEFAULTS[i] ? "  *" : "");
    return;
  }
  else if (cmd == "forget") {
    if (bcast) { Console.println("needs an address"); return; }
    if (sfctl::forget(addr))
      Console.printf("[%u] stored settings deleted (module keeps its current ones until reset)\n", addr);
    return;
  }
  else if (cmd == "cycle") {
    if (bcast) {                               // all known modules step to the same flap together
      int first = 0, count = 0;
      for (int a = 1; a <= MAX_ADDR; a++) {
        if (!sfctl::known(a)) continue;
        if (!sfctl::getStatus(a, s)) { Console.printf("[%d] no reply\n", a); return; }
        if (!(s.flags & F_HOMED)) { Console.printf("[%d] not homed, run home first\n", a); return; }
        if (!first) {
          int32_t v[K_COUNT];
          if (!sfctl::getCfg(a, v)) { Console.printf("[%d] no reply\n", a); return; }
          first = a; cycleFlaps = v[K_FLAPS];
          cycleNext = (lroundf(s.flapX100 / 100.0f) + 1) % cycleFlaps;
        }
        count++;
      }
      if (!count) { Console.println("no modules known (scan first)"); return; }
      cycleAddr = ADDR_BCAST; cycleFailed = cycleInFlight = cycleHoming = false;
      cycleStep = 1; cycleGap = 1000;
      cycleLeft = hasArg ? arg : cycleFlaps;
      cycleAt = millis();
      Console.printf("[*] cycling %d modules, %d flaps, 1 s each, from flap %d of module %d (x stops)\n",
                    count, cycleLeft, cycleNext, first);
      return;
    }
    int32_t v[K_COUNT];
    if (!sfctl::getCfg(addr, v) || !sfctl::getStatus(addr, s)) { Console.printf("[%u] no reply\n", addr); return; }
    if (!(s.flags & F_HOMED)) { Console.printf("[%u] not homed, run home first\n", addr); return; }
    cycleAddr = addr; cycleFlaps = v[K_FLAPS]; cycleInFlight = cycleHoming = false;
    cycleStep = 1; cycleGap = 1000;
    cycleLeft = hasArg ? arg : cycleFlaps;
    cycleNext = (lroundf(s.flapX100 / 100.0f) + 1) % cycleFlaps;
    cycleAt = millis();
    Console.printf("[%u] cycling %d flaps, 1 s each (x stops)\n", addr, cycleLeft);
    return;
  }
  else { Console.printf("unknown command '%s' (? for help)\n", cmd.c_str()); return; }

  if (cmd == "x") { cycleLeft = 0; cycleInFlight = cycleHoming = false; }
  const bool starts = motion || c == C_IDENT;
  if (bcast) {
    if (!starts) sfctl::request(addr, c, f, payload, n);
    if (!starts || sfctl::startMotor(addr, c, s, payload, n) == sfctl::Start::sent)
      Console.printf("[*] sent %s\n", cmd.c_str());
    if (c == C_SET)
      for (int a = 1; a <= MAX_ADDR; a++)
        if (sfctl::known(a) && !sfctl::autoSave(a)) Console.printf("[%d] not stored here: run '%d save'\n", a, a);
    if (motion) follow(addr);
    return;
  }
  if (starts) {
    const auto start = sfctl::startMotor(addr, c, s, payload, n);
    if (start == sfctl::Start::waiting) { if (motion) follow(addr); return; }
    if (start == sfctl::Start::failed) { Console.printf("[%u] no reply\n", addr); return; }
  } else if (!sfctl::getStatus(addr, s, c, payload, n)) { Console.printf("[%u] no reply\n", addr); return; }
  if (c == C_FLAP && s.stop == R_NOTHOMED) { printResult(addr, s); return; }
  if (motion) follow(addr);
  else if (c == C_SET || c == C_STOP || c == C_ZERO || c == C_IDENT) printStatus(addr, s);
  if (c == C_SET && sfctl::autoSave(addr)) Console.printf("[%u] saved\n", addr);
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
      if (overflow) Console.println("console line too long; input discarded");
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
  while (Console.available() && !delivered) {
#ifdef SFCTL_COOPERATIVE
    text(Console.read());
#else
    networkConsole.feed(Console.read(), line.empty() && !overflow, text);
#endif
  }
}

static void serviceMotion(uint32_t now, uint8_t addr, const Status &status) {
  if (addr && following[addr] && status.mode == M_IDLE) {
    following[addr] = false;
    printResult(addr, status);
    if (addr == cycleAddr && cycleLeft > 0 && cycleInFlight) {
      cycleInFlight = false;
      if (status.stop == R_DONE && --cycleLeft > 0) cycleAt = now + cycleGap;
      else cycleLeft = 0;
    }
    // An all-module cycle needs every module to finish each step on that step's flap: a stale R_DONE (or the
    // opening home's R_HOMED) from a module that missed the broadcast must not count. The home itself may
    // end R_HOMED or R_DONE (on to its rest flap).
    if (cycleAddr == ADDR_BCAST && cycleLeft > 0) {
      const bool done = cycleHoming ? status.stop == R_DONE || status.stop == R_HOMED
                                    : status.stop == R_DONE && (status.flags & F_HOMED) && cycleTarget >= 0 &&
                                          lroundf(status.flapX100 / 100.0f) % cycleFlaps == cycleTarget;
      if (!done) cycleFailed = true;
    }
  }
  if (const uint8_t a = sfctl::takeFailedStart()) {
    following[a] = false;
    if (a == cycleAddr) cycleLeft = 0;
    else if (cycleAddr == ADDR_BCAST) cycleFailed = true;
  }
  for (int a = 1; a <= MAX_ADDR; a++) {
    if (following[a] && sfctl::module(a)->waiting) followStart[a] = now;   // its time starts with its motor
    if (!following[a] || now - followStart[a] <= FOLLOW_MAX_MS) continue;
    following[a] = false;
    Console.printf("[%d] still moving after 30 s, stopped following\n", a);
    if (a == cycleAddr) cycleLeft = 0;
    else if (cycleAddr == ADDR_BCAST) cycleFailed = true;
  }

  // The web cycle's opening home: every module must have homed before the first step.
  if (cycleAddr == ADDR_BCAST && cycleLeft > 0 && cycleHoming && !cycleBusy()) {
    cycleHoming = false;
    // Homing ends on each module's rest flap: every module must have settled on the same one, which the first
    // step then counts from (one absolute target can't step different starting flaps by the same amount).
    int settled = -1;
    for (int a = 1; a <= MAX_ADDR && !cycleFailed; ++a) {
      const auto *item = sfctl::module(a);
      if (!item || !item->known) continue;
      if (!item->hasStatus || !(item->status.flags & F_HOMED)) { cycleFailed = true; break; }
      const int flap = (int)(lroundf(item->status.flapX100 / 100.0f) % cycleFlaps);
      if (settled >= 0 && flap != settled) {
        Console.println("[*] the modules finished homing on different flaps (rest settings differ), cycle stopped");
        cycleFailed = true;
      }
      settled = flap;
    }
    if (cycleFailed || settled < 0) { Console.println("[*] a module didn't home, cycle stopped"); cycleLeft = 0; }
    else { cycleNext = (settled + cycleStep) % cycleFlaps; cycleAt = now + cycleGap; }
  }
  if (cycleAddr == ADDR_BCAST && cycleLeft > 0 && cycleInFlight && !cycleBusy()) {
    cycleInFlight = false;
    if (cycleFailed) { Console.println("[*] a module stopped short, cycle stopped"); cycleLeft = 0; }
    else if (--cycleLeft > 0) cycleAt = now + cycleGap;
  }
  cycleRunning.store(cycleLeft > 0);
  if (cycleLeft <= 0 || cycleHoming || cycleInFlight || cycleBusy() || (int32_t)(now - cycleAt) < 0) return;

  const uint8_t flap = cycleNext;
  cycleTarget = flap;
  cycleNext = (cycleNext + cycleStep) % cycleFlaps;
  Status reply;
  if (sfctl::startMotor(cycleAddr, C_FLAP, reply, &flap, 1) == sfctl::Start::failed) { Console.printf("[%u] no reply, cycle stopped\n", cycleAddr); cycleLeft = 0; return; }
  follow(cycleAddr);
  cycleInFlight = true;
}

static void serviceWatch(uint32_t now) {
  if (sfctl::busPowered() && watchMs && now - lastWatch >= watchMs) {
    lastWatch = now;
    Status status;
    if (sfctl::getStatus(cur, status)) printStatus(cur, status);
    else Console.printf("[%u] no reply\n", cur);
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
  Console.printf("loop max: %lu us\n", (unsigned long)loopMaxUs.exchange(0));
}
#endif

namespace sfctl {

void runConsole(void *context) {
  auto &runtime = *static_cast<Runtime *>(context);
#ifndef SFCTL_COOPERATIVE
  cycleRuntime = &runtime;
#endif
  bool placePending = true, homePending = false, firstPlacement = true;
  uint32_t placedPower = busPowerGeneration(), homedLosses = 0, retryHomeAt = 0;
  // Hot-plug check: while nothing moves, a discover round every PROBE_MS finds a module waiting for an address.
  constexpr uint32_t PROBE_MS = 10000, PROBE_MAX_MS = 600000;
  uint32_t probeAt = millis() + PROBE_MS, probeGap = PROBE_MS;

  for (;;) {
    networkConsole.service();
    if (modulefw::busy()) {
      runtime.cancelCommit();
      if (modulefw::service(!placePending && busPowered())) placePending = true;   // updated modules restarted
      if (modulefw::transferring()) {
        vTaskDelay(1);
        continue;
      }
    }
    manualActivity = false;
    const uint32_t powerGeneration = busPowerGeneration();
    if (!busPowered() || powerGeneration != placedPower) {
      runtime.powerRecovery.store(true);
      runtime.cancelCommit();
      cancelStarts();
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
      Console.printf("selected module %u\n", cur);
      // A board that switches the modules' power has just reset them all, so they need to home at start-up too.
      homePending = count && (losses != homedLosses || (firstPlacement && carrier::snapshot().hasSwitch));
      firstPlacement = false;
      homedLosses = losses;
      retryHomeAt = millis();
      runtime.powerRecovery.store(homePending);
    }
    if (homePending && int32_t(millis() - retryHomeAt) >= 0) {
      Status reply;
      retryHomeAt = millis() + 250;
      if (restoreIfReset(ADDR_BCAST) && startMotor(ADDR_BCAST, C_HOME, reply) != Start::failed) {
        follow(ADDR_BCAST);
        homePending = false;
        runtime.powerRecovery.store(false);
      }
    }
    if (!placePending && !homePending && busPowered() && int32_t(millis() - probeAt) >= 0) {
      bool idle = !runtime.busy() && !startsWaiting() && cycleLeft == 0 && !modulefw::busy() && !sfctl::calibrating();
      for (int a = 1; a <= MAX_ADDR && idle; a++) {
        const auto *item = module(a);
        idle = !following[a] && !(item && item->moving);
      }
      if (idle) {
        bool stuck = false;
        if (probeUnplaced() > 0) {
          Console.println("a module is waiting for an address");
          runtime.cancelCommit();
          placeModules();
          stuck = probeUnplaced() > 0;   // still answering after a placement: it can't be placed (check its ENUM wiring)
        }
        // Back off from a module that can't be placed instead of re-placing every module every 10 s.
        probeGap = stuck ? (probeGap * 2 < PROBE_MAX_MS ? probeGap * 2 : PROBE_MAX_MS) : PROBE_MS;
      }
      probeAt = millis() + probeGap;
    }
    publishPanel(runtime);
    if (!sfctl::calibrating()) {
      serviceInput();
      if (modulefw::transferring()) continue;
      if (!sfctl::calibrating()) {
        panelAction(carrier::nextAction());
        bool stopCycle = false;
        if (ha::serviceConsole(runtime, stopCycle)) manualActivity = true;
        if (stopCycle) { cycleLeft = 0; cycleInFlight = cycleHoming = false; }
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
      while (Console.available() && !abort)
        networkConsole.feed(Console.read(), true, [&](uint8_t byte) { abort = tolower(byte) == 'x'; });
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
  // The app starts paused: it leaves the modules alone until Pause updates is turned off (App page, Home
  // Assistant, or the app's settings).
  runtime.pauseAutomaticUpdates(true);
  Console.println("\n=== Split-flap controller (modules over RS-485) ===  ? for commands");
  printInfo();
  if (xTaskCreate(runConsole, "sfconsole", 6144, &runtime, tskIDLE_PRIORITY + 1, nullptr) == pdPASS) return true;
  Console.println("could not start the console task");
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
  Console.begin(115200);
  if (!begin(bus, pins)) return false;
  Console.println("\n=== Split-flap controller (modules over RS-485) ===  ? for commands");
  place();
  for (int addr = 1; addr <= MAX_ADDR; ++addr)
    if (known(addr)) { cur = addr; break; }
  Console.printf("selected module %u\n", cur);
  return true;
}

void serviceBench() {
  serviceBus();
  if (!calibrating()) serviceInput();
  if (calibrating()) {
    bool abort = false;
    while (Console.available() && !abort) abort = tolower(Console.read()) == 'x';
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
