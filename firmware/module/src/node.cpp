// Split-flap module firmware (STM32G031, pcb/module-board), bench version 1.
// RS-485 slave. Motion logic ported from the N20 bench sketch.
//
// Addressing: the default build is the same image on every board. It powers up unplaced (address 0) and the
// host places it over the bus, in ENUM chain order (sfbus.h).
//
//   PC15 LED                    PA0/PA1 ENC_A/B  TIM2 encoder mode (AF2)
//   PA6/PA7 MOT_IN1/IN2 TIM3    PA4 ISEN_ADC     PA5 HALL (low = magnet, EXTI)
//   PA9/PA10/PB3 USART1 bus     PB7 ENUM_IN      PB9 ENUM_OUT
//
// LED: unplaced = 2 Hz blink. Once placed, N blinks = this board's address, then a 1 Hz heartbeat. Lit while
// the motor runs and briefly on every frame addressed to it. C_IDENT blinks it fast for 3 s.
//
// Motor drive is slow decay (drive / brake PWM), like the TB6612 on the bench rig, so the bench duty
// settings carry over. One direction pin is held high and the other PWMs: IN low = drive, IN high = brake.
//
// This file touches no hardware directly: every pin, timer and register is behind include/hw.h (implemented for
// the STM32 in hw_stm32.cpp) and the bus UART behind usart.h, so the logic below also compiles and runs on the PC.
#ifndef SFBUS_BRIDGE
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include "hw.h"
#include "sfbus.h"
#include "motion.h"
#include "usart.h"
#if defined(SFBUS_RELOCATED) && defined(SFBUS_PY32)
#include "boot_py32_layout.h"
#elif defined(SFBUS_RELOCATED)
#include "boot_stm32_layout.h"
#endif

// The Arduino core's main() calls these two with C linkage (its Arduino.h declares them that way; this file no
// longer includes it).
extern "C" void setup();
extern "C" void loop();

using namespace sfbus;
using hw::delayMicroseconds;
using hw::enumIn;
using hw::enumOut;
using hw::millis;

static const uint32_t REPLY_DELAY_US = 500;    // let the host turn its transceiver round
static const uint32_t SETTLE_MS     = 200;
static const uint32_t DRIVE_MAX_MS  = 10000;
static const uint32_t REV_MAX_MS    = 20000;   // the longest one drum revolution may take: about 5 s at the slow-zone duty
static const uint32_t IDENT_MAX_MS  = REV_MAX_MS;   // an identify turn is one revolution; past this it stops whatever the encoder says
static const uint32_t MOVE_SPARE_MS = 2000;    // on top of a move's distance: the start-up ramp and the last few counts
static const uint32_t HOMING_MAX_MS = 2 * REV_MAX_MS + MOVE_SPARE_MS;   // homing gives up after two revolutions
static const int32_t  MOVE_MAX_COUNTS = 1 << 30;   // count differences are exact below 2^31: no move comes near it
static const int32_t  STALL_MIN_MS  = 50, STALL_MAX_MS = 60000;   // the stall guard can be tuned, not switched off
static const uint32_t ILIM_HOLD_MS  = 250;

template <typename T> static T clampTo(T v, T lo, T hi) { return v < lo ? lo : (v > hi ? hi : v); }

static int32_t cfg[K_COUNT];
static Parser  parser;
static uint32_t pwmTop;                        // ARR + 1 (full-scale compare value)

// --------------------------------------------------------------- state ---

static uint8_t  myAddr = ADDR_NEW;             // 0 = not placed yet
static uint32_t placedMs = 0;                  // when the address was taken (LED blink count starts here)
static uint8_t  mode = M_IDLE;
static uint8_t  stopReason = R_NONE;
static bool     fresh = true;                  // no SET since reset
static bool     homed = false;
static int32_t  hallZero = 0;
static int32_t  target = 0;
static uint8_t  targetFlap = 255;
static int32_t  brakeLead = 0;                 // for the move under way: the learned lead, or less for a short one
static int      dutyPct = 0;
static int32_t  lastErr = 0, aux = 0;
static uint32_t moveStartMs = 0, lastMoveMs = 0;
static uint32_t moveLimitMs = 0;               // the move under way stops with R_TIMEOUT past this
static int32_t  moveStartCount = 0, lastSeenCount = 0;
static uint32_t settleUntil = 0;
enum Settle { S_MOVE, S_HOME, S_STOP };
static Settle   settleKind = S_STOP;
static uint32_t identUntil = 0, rxFlashUntil = 0;
static bool     identBlink = false, rxFlash = false;   // the times above are only read while these are set
static uint32_t milliamps = 0, peakmA = 0, overSince = 0;
static int      testStage = 0;
static uint32_t testT0 = 0;
static int32_t  testC0 = 0, testC1 = 0;


static volatile bool     hallHit = false;
static volatile int32_t  hallRaw = 0;
static volatile uint32_t hallEdges = 0;

// ------------------------------------------------------------- encoder ---

// + = forward (flaps falling). Board #1: IN1 drive made the raw count rise; 'dir' flips both together.
static int32_t toFwd(int32_t raw) { return cfg[K_DIR] ? -raw : raw; }
static int32_t enc() { return toFwd(hw::encRaw()); }

// ---------------------------------------------------------------- hall ---

static void hallIsr() {
  hallEdges++;
  if (!hallHit) { hallRaw = hw::encRaw(); hallHit = true; }
}

// --------------------------------------------------------------- motor ---

static void setDuty(int pct) {                 // signed: + forward, - reverse, 0 coast
  pct = clampTo(pct, -100, 100);
  dutyPct = pct;
  if (pct == 0) { hw::pwmWrite(1, 0); hw::pwmWrite(2, 0); return; }
  bool in1 = (pct > 0) != (cfg[K_DIR] != 0);   // drive OUT1 high (raw count rises)
  uint32_t pwm = pwmTop * (uint32_t)(100 - abs(pct)) / 100;   // share of the period spent braking
  if (in1) { hw::pwmWrite(1, pwmTop); hw::pwmWrite(2, pwm); }
  else     { hw::pwmWrite(2, pwmTop); hw::pwmWrite(1, pwm); }
}

static void brake() { dutyPct = 0; hw::pwmWrite(1, pwmTop); hw::pwmWrite(2, pwmTop); }

static void settle(Settle kind, uint32_t now) {
  brake();
  mode = M_SETTLE;
  settleKind = kind;
  settleUntil = now + (kind == S_STOP ? 100 : SETTLE_MS);
}

static void stopNow(uint8_t why) {
  stopReason = why;
  testStage = 0;
  settle(S_STOP, millis());
}

static void startMotion(uint8_t m, int pct) {
  uint32_t now = millis();
  mode = m;
  stopReason = R_NONE;
  peakmA = 0;
  overSince = 0;
  moveStartMs = lastMoveMs = now;
  moveStartCount = lastSeenCount = enc();
  setDuty(m == M_DRIVE || cfg[K_RAMP] <= 0 ? pct : (pct < (int)cfg[K_SLOW] ? pct : (int)cfg[K_SLOW]));   // MOVE/HOMING ramp up
}

static int rampUpDuty(int top, uint32_t now) {
  return motion::rampUpDuty(top, cfg[K_SLOW], cfg[K_RAMP], now - moveStartMs);
}

// ---------------------------------------------------------- flap maths ---
// (include/motion.h, unit-tested)

static int32_t flapTarget(int flap) {          // next forward position showing this flap
  return motion::flapTarget(hallZero, cfg[K_FOFF], cfg[K_CPR], cfg[K_FLAPS], cfg[K_LEAD], flap, enc());
}

static float currentFlap() {
  return motion::currentFlap(enc(), hallZero, cfg[K_FOFF], cfg[K_CPR], cfg[K_FLAPS]);
}

static void goFlap(int flap) {
  if (!homed) { stopReason = R_NOTHOMED; return; }
  flap = motion::wrapFlap(flap, cfg[K_FLAPS]);
  targetFlap = flap;
  target = flapTarget(flap);
  brakeLead = cfg[K_LEAD];
  moveLimitMs = motion::moveTimeLimit(motion::countDiff(target, enc()), cfg[K_CPR], REV_MAX_MS, MOVE_SPARE_MS);
  startMotion(M_MOVE, cfg[K_FAST]);
}

static void moveBy(int64_t delta) {
  if (delta <= 0 || delta > MOVE_MAX_COUNTS) return;   // forward only: flaps only fall one way
  target = motion::countAdd(enc(), delta);
  targetFlap = 255;
  brakeLead = motion::countMoveLead(cfg[K_LEAD], (int32_t)delta);
  moveLimitMs = motion::moveTimeLimit(delta, cfg[K_CPR], REV_MAX_MS, MOVE_SPARE_MS);
  startMotion(M_MOVE, cfg[K_FAST]);
}

// ---------------------------------------------------------- bus replies ---

static void replyFrom(uint8_t addr, uint8_t cmd, const void *p, uint8_t n) {
  uint8_t buf[MAX_FRAME];
  size_t len = encode(buf, addr, cmd | REPLY, p, n);
  delayMicroseconds(REPLY_DELAY_US);
  bus_write(buf, len);
}

static void reply(uint8_t cmd, const void *p, uint8_t n) { replyFrom(myAddr, cmd, p, n); }

static void replyStatus(uint8_t cmd) {
  Status s = {};
  s.fw = FW_VERSION;
  s.mode = mode;
  s.flags = (homed ? F_HOMED : 0) | (hw::hallActive() ? F_HALL : 0) | (fresh ? F_FRESH : 0)
          | (enumIn() ? F_ENUM : 0);
  s.stop = stopReason;
  s.count = enc();
  s.flapX100 = homed ? (int16_t)lroundf(currentFlap() * 100) : -1;
  s.lastErr = clampTo<int32_t>(lastErr, -32768, 32767);
  s.aux = clampTo<int32_t>(aux, -32768, 32767);
  s.duty = dutyPct;
  s.target = targetFlap;
  s.mA = milliamps;
  s.peakmA = peakmA;
  s.lead = cfg[K_LEAD];
  s.uptimeMs = millis();
  reply(cmd, &s, sizeof s);
}

static Ping moduleIdentity() {
  uint32_t uid[3];
  hw::uid(uid);
#ifdef SFBUS_RELOCATED
  update::Image image{};
  update::parseImage(reinterpret_cast<const uint8_t *>(moduleBoot::METADATA),
                     update::HEADER_BYTES, image);
  return { FW_VERSION, { uid[0], uid[1], uid[2] }, image.version, moduleBoot::VERSION, hw::deviceId(),
           moduleBoot::REVISION };
#else
  return { FW_VERSION, { uid[0], uid[1], uid[2] }, 0, 0, hw::deviceId(), 0 };
#endif
}

// C_DISCOVER / C_ASSIGN, sent to address 0. Only a module that is not placed and has ENUM_IN high takes part.
static void handleEnum(const Frame &f) {
  if (myAddr != ADDR_NEW || !enumIn()) return;
  const Ping me = moduleIdentity();
  if (f.cmd == C_DISCOVER) {
    if (f.len < 1) return;
    uint32_t uid[3];
    memcpy(uid, me.uid, sizeof uid);
    delayMicroseconds(discoverSlot(uid, f.data[0]) * SLOT_US);
    replyFrom(ADDR_NEW, f.cmd, &me, sizeof me);
  } else {
    if (f.len < sizeof(AssignMsg)) return;
    AssignMsg m;
    memcpy(&m, f.data, sizeof m);
    if (memcmp(m.uid, me.uid, sizeof me.uid) != 0 || m.addr < 1 || m.addr > ADDR_MAX) return;
    myAddr = m.addr;
    placedMs = millis();                       // ENUM_OUT stays low until C_ADVANCE
    replyFrom(myAddr, f.cmd, &me, sizeof me);
  }
}

static void handle(const Frame &f) {
  if (f.cmd & REPLY) return;
  if (f.cmd == C_DISCOVER || f.cmd == C_ASSIGN) { if (f.addr == ADDR_NEW) handleEnum(f); return; }
  if (f.cmd == C_UNASSIGN) {
    if (f.addr == ADDR_BCAST) {
      if (mode != M_IDLE) stopNow(R_USER);
      myAddr = ADDR_NEW;
      enumOut(false);
    }
    return;
  }
  if (f.cmd == C_ADVANCE) {                    // the next module in the row may now be placed
    if (f.addr == ADDR_BCAST && myAddr != ADDR_NEW) enumOut(true);
    return;
  }
  if (myAddr == ADDR_NEW) return;              // not placed: only the enumeration commands above
  bool mine = f.addr == myAddr;
  if (!mine && f.addr != ADDR_BCAST) return;
  rxFlashUntil = millis() + 40;
  rxFlash = true;

  switch (f.cmd) {
#ifdef SFBUS_RELOCATED
    case C_UPDATE_ENTER: {
      if (!mine) return;
      const update::ReplyMsg response{0, f.len ? update::Result::invalid : update::Result::ok};
      if (f.len) {
        reply(f.cmd, &response, sizeof response);
        return;
      }
      setDuty(0);
      moduleBoot::mailbox()[1] = myAddr | (hw::enumOutHigh() ? 0x100u : 0u);
      moduleBoot::mailbox()[0] = moduleBoot::REQUEST;
      reply(f.cmd, &response, sizeof response);
      hw::systemReset();
    }
#endif
    case C_PING: {
      if (!mine) return;
      const Ping p = moduleIdentity();
      reply(f.cmd, &p, sizeof p);
      return;
    }
    case C_GET:
      if (mine) reply(f.cmd, cfg, sizeof cfg);
      return;
    case C_STATUS: break;
    case C_STOP:  if (mode != M_IDLE && mode != M_SETTLE) stopNow(R_USER); else stopReason = R_USER; break;
    case C_HOME:
      hallHit = false;
      startMotion(M_HOMING, cfg[K_HOME]);
      break;
    case C_FLAP:  if (f.len >= 1) goFlap(f.data[0]); break;
    case C_DRIVE:
      if (f.len >= 1) {
        int8_t pct = (int8_t)f.data[0];
        if (pct == 0) stopNow(R_USER); else startMotion(M_DRIVE, pct);
      }
      break;
    case C_MOVE:  if (f.len >= 4) { int32_t d; memcpy(&d, f.data, 4); moveBy(d); } break;
    case C_REV:   if (f.len >= 2) { int16_t n; memcpy(&n, f.data, 2); moveBy((int64_t)n * cfg[K_CPR]); } break;
    case C_SET:
      if (f.len >= sizeof(SetMsg)) {
        SetMsg m; memcpy(&m, f.data, sizeof m);
        if (m.key < K_COUNT) {
          if (m.key == K_DIR && (m.value != 0) != (cfg[K_DIR] != 0)) homed = false;   // count sign flips
          cfg[m.key] = m.value;
          if (cfg[K_FLAPS] < 1) cfg[K_FLAPS] = 1;
          if (cfg[K_CPR] < 1) cfg[K_CPR] = 1;
          fresh = false;
        }
      }
      break;
    case C_ZERO:
      // A move under way is aimed at a count on the old scale: stop it rather than let it chase that.
      if (mode != M_IDLE && mode != M_SETTLE) stopNow(R_USER);
      hw::encZero();
      homed = false;
      break;
    case C_TEST:
      if (mode == M_IDLE) { mode = M_TEST; testStage = 1; testT0 = millis(); testC0 = enc(); stopReason = R_NONE; setDuty(30); }
      break;
    case C_IDENT:
      identUntil = millis() + 3000;
      identBlink = true;
      // One forward drum revolution at the slow-zone duty: every flap goes past and the same flap shows again, so the display
      // and the homed count are unchanged. Never interrupts a move: then it only blinks.
      if (mode == M_IDLE) {
        // Homed: the calibrated position of the flap showing now, one revolution on, so repeated turns can't
        // add up stopping errors. Not homed: one revolution from here.
        if (homed) {
          const int flap = motion::wrapFlap((int)lroundf(currentFlap()), cfg[K_FLAPS]);
          target = motion::flapTarget(hallZero, cfg[K_FOFF], cfg[K_CPR], cfg[K_FLAPS], 0, flap,
                                      motion::countAdd(enc(), cfg[K_CPR] / 2));
          targetFlap = flap;
        } else {
          target = motion::countAdd(enc(), cfg[K_CPR]);
          targetFlap = 255;
        }
        startMotion(M_IDENT, cfg[K_SLOW]);
      }
      break;
    default: return;
  }
  if (mine) replyStatus(f.cmd);
}

// ----------------------------------------------------------- self-test ---
// Forward 30 % for 250 ms, brake, reverse 250 ms, brake. Same verdicts as the N20 bench 'test'.

static void testStep(uint32_t now) {
  uint32_t t = now - testT0;
  if (testStage == 1 && t >= 250)  { brake(); testStage = 2; }
  else if (testStage == 2 && t >= 400) { testC1 = enc(); setDuty(-30); testStage = 3; }
  else if (testStage == 3 && t >= 650) { brake(); testStage = 4; }
  else if (testStage == 4 && t >= 800) {
    int32_t c2 = enc();
    setDuty(0);
    testStage = 0;
    mode = M_IDLE;
    int32_t fwd = motion::countDiff(testC1, testC0), back = motion::countDiff(c2, testC1);
    lastErr = fwd; aux = back;
    stopReason = motion::testVerdict(fwd, back);
  }
}

// ---------------------------------------------------------------- main ---

void setup() {
  for (int i = 0; i < K_COUNT; i++) cfg[i] = KEY_DEFAULTS[i];
  hw::ledInit();
  pwmTop = hw::pwmInit();                      // motor coasting before anything else
  hw::encInit();
  hw::adcInit();
  hw::hallInit(hallIsr);
  hw::enumInit();
  bus_init(BAUD);
}

void loop() {
  int b;
  while ((b = bus_read()) >= 0)
    if (parser.feed((uint8_t)b, millis())) handle(parser.frame());

  uint32_t now = millis();
  int32_t c = enc();

  // motor current: one ADC read every 5 ms, light filter. ISEN only sees current while driving
  // (not during the brake part of each PWM period), so this reads roughly I x duty.
  static uint32_t adcMs = 0;
  if (now - adcMs >= 5) {
    adcMs = now;
    uint32_t mA = hw::adcRead() * 10000u / 4095u;   // 12-bit, 3.3 V / 0.33 ohm full scale
    milliamps = (milliamps * 3 + mA) / 4;
    bool running = mode == M_DRIVE || mode == M_MOVE || mode == M_HOMING || mode == M_IDENT;
    if (running && milliamps > peakmA) peakmA = milliamps;
    if (running && cfg[K_ILIM] > 0 && milliamps > (uint32_t)cfg[K_ILIM]) {
      if (!overSince) overSince = now;
      else if (now - overSince > ILIM_HOLD_MS) stopNow(R_OVERCURRENT);
    } else overSince = 0;
  }

  // hall: noise guard (a real pass is 2 edges per drum rev), then homing
  static uint32_t noiseMs = 0, noiseEdges = 0;
  static bool noisy = false;
  if (now - noiseMs >= 1000) {
    noisy = hallEdges - noiseEdges > 40;
    noiseEdges = hallEdges; noiseMs = now;
    if (noisy && mode == M_HOMING) stopNow(R_HALLNOISE);
  }
  if (mode == M_HOMING && hallHit && !noisy) {
    hallZero = toFwd(hallRaw);
    homed = true;
    stopReason = R_HOMED;
    settle(S_HOME, now);
  }

  if (mode == M_MOVE) {
    int32_t remaining = motion::countDiff(target, c);
    int fast = cfg[K_FAST], slow = cfg[K_SLOW], zone = cfg[K_ZONE], dzone = cfg[K_DZONE];
    if (remaining <= brakeLead) {
      stopReason = R_DONE;
      settle(S_MOVE, now);
    } else if (now - moveStartMs > moveLimitMs) {
      // The count never got there in the time its distance allows: an encoder that isn't following the drum
      // must not keep the motor running.
      stopNow(R_TIMEOUT);
    } else {
      int duty = motion::moveDuty(rampUpDuty(fast, now), remaining, fast, slow, zone, dzone);
      if (duty != dutyPct) setDuty(duty);
    }
  } else if (mode == M_HOMING) {
    int duty = rampUpDuty(cfg[K_HOME], now);
    if (duty != dutyPct) setDuty(duty);
    if (motion::countDiff(c, moveStartCount) > 2 * cfg[K_CPR]) stopNow(R_NOHALL);
    else if (now - moveStartMs > HOMING_MAX_MS) stopNow(R_TIMEOUT);
  } else if (mode == M_DRIVE) {
    if (now - moveStartMs > DRIVE_MAX_MS) stopNow(R_TIMEOUT);
  } else if (mode == M_TEST) {
    testStep(now);
  } else if (mode == M_IDENT) {
    // The slow-zone duty throughout. Stops at the brake lead without learning from it: the lead is tuned for
    // moves at the fast duty. The time limit holds whatever the encoder says.
    // The brake lead is learnt at the fast duty; the drum runs on less at the slow duty, so scale it down.
    const int32_t lead = cfg[K_FAST] > 0 ? cfg[K_LEAD] * cfg[K_SLOW] / cfg[K_FAST] : cfg[K_LEAD];
    if (now - moveStartMs > IDENT_MAX_MS) stopNow(R_TIMEOUT);
    else if (motion::countDiff(target, c) <= lead) settle(S_STOP, now);
  }

  // Stall guard: the count has to make headway. A move, a home and an identify turn all run forward, so
  // headway is a count beyond the furthest reached: an encoder that only dithers, or counts the wrong way
  // (swapped phases), doesn't pass for a turning drum. A plain drive is the bench command, can be asked to run
  // either way and has its own time limit: there any change counts.
  if (mode == M_DRIVE || mode == M_MOVE || mode == M_HOMING || mode == M_IDENT) {
    const bool headway = mode == M_DRIVE ? c != lastSeenCount : motion::countDiff(c, lastSeenCount) > 0;
    const uint32_t stallMs = (uint32_t)clampTo<int32_t>(cfg[K_STALL], STALL_MIN_MS, STALL_MAX_MS);
    if (headway) { lastSeenCount = c; lastMoveMs = now; }
    else if (now - moveStartMs > 400 && now - lastMoveMs > stallMs) stopNow(R_STALL);
  }

  // settled: coast, record where it stopped
  if (mode == M_SETTLE && (int32_t)(now - settleUntil) >= 0) {
    setDuty(0);
    mode = M_IDLE;
    if (settleKind == S_HOME) {
      aux = motion::countDiff(c, hallZero);
      if (cfg[K_REST] >= 0) goFlap(cfg[K_REST]);
    } else if (settleKind == S_MOVE) {
      int32_t err = motion::countDiff(c, target);
      lastErr = err;
      // Only moves to a flap teach the lead: a nudge stops from a lower speed, and would spoil it for them.
      if (cfg[K_AUTO] && targetFlap != 255) cfg[K_LEAD] = motion::learnLead(cfg[K_LEAD], err);
    }
  }

  // LED: unplaced = 2 Hz; address blinks once placed, then heartbeat; lit while moving / on traffic; fast blink to identify
  bool led;
  uint32_t since = now - placedMs;
  // Ended by a signed difference, so both still end on time when millis() wraps (every 49.7 days).
  if (identBlink && (int32_t)(now - identUntil) >= 0) identBlink = false;
  if (rxFlash && (int32_t)(now - rxFlashUntil) >= 0) rxFlash = false;
  if (identBlink)                  led = (now % 200) < 100;
  else if (myAddr == ADDR_NEW)     led = (now % 500) < 250;
  else if (since < 600u * myAddr + 500) led = since >= 500 && ((since - 500) % 600) < 300;
  else                             led = mode != M_IDLE || rxFlash || (now % 1000) < 60;
  hw::ledSet(led);
}
#endif
