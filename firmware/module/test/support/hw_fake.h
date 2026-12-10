// A software fake of the module hardware seam (include/hw.h) and the bus UART (src/usart.h), so src/node.cpp
// runs on the PC. Header-only: a test includes this and then node.cpp in one translation unit.
//
// Time is virtual microseconds. It moves only when the firmware blocks (delayMicroseconds, bus_write) or when a
// test calls advanceUs(), and every advance calls the fake motor first, so the encoder and the hall sensor
// follow the PWM the firmware wrote.
#pragma once
#include <stdint.h>
#include <deque>
#include <vector>
#include "hw.h"
#include "../../src/usart.h"

namespace fake {

const uint32_t BYTE_US = 40;           // one byte on the 250 kbps bus (10 bits)
const uint32_t PWM_TOP = 3200;         // 64 MHz timer clock / 20 kHz

struct TxFrame {
  uint64_t startUs;                    // when bus_write() was called
  std::vector<uint8_t> bytes;
};

struct World {
  uint64_t nowUs = 0;

  // pins
  bool led = false;
  bool enumInPin = false;
  bool enumOutPin = false;
  bool hallLow = false;                // low = magnet at the sensor
  void (*hallIsr)() = nullptr;

  // encoder and motor
  int32_t encoder = 0;
  int64_t motorMicroCounts = 0;        // fractional counts not yet delivered to the encoder
  uint32_t pwm[3] = {0, 0, 0};         // [1], [2]: compare values last written
  uint32_t pwmWrites = 0;
  int32_t countsPerSecondAtFull = 4000;
  bool motorFree = true;               // false: the drum is jammed, the encoder does not move
  int32_t hallEdgeAt = INT32_MIN;      // raw count at which a falling hall edge fires, if any
  int32_t hallEdgeAtWidth = 40;        // the magnet is under the sensor for this many counts
  uint32_t adc = 0;
  uint32_t uid[3] = {0x1234u, 0x5678u, 0x9abcu};
  uint16_t devid = 0x460;

  // bus
  std::deque<uint8_t> rx;
  std::vector<TxFrame> tx;
  uint64_t blockedUs = 0;              // total time spent inside delayMicroseconds
};

inline World w;

// Fresh pins, motor and bus; the clock keeps running so firmware statics keyed to time stay consistent.
inline void reset() {
  uint64_t keep = w.nowUs;
  w = World();
  w.nowUs = keep;
}

// Move time forward, letting the motor run for the elapsed time under the PWM written so far.
inline void advanceUs(uint32_t us) {
  // The firmware drives one direction pin high and PWMs the other (drive / brake). Channel 1 held at the full
  // period with channel 2 below it means forward; the reverse of that is backward. Torque follows the share of
  // the period spent driving.
  if (w.motorFree) {
    bool fwd = w.pwm[1] >= PWM_TOP && w.pwm[2] < PWM_TOP;
    bool back = w.pwm[2] >= PWM_TOP && w.pwm[1] < PWM_TOP;
    if (fwd || back) {
      uint32_t brakeShare = fwd ? w.pwm[2] : w.pwm[1];
      int64_t driveShare = PWM_TOP - brakeShare;
      // Whole counts only reach the encoder, but the fraction is carried so a slow drum still turns when
      // time is advanced in small steps.
      w.motorMicroCounts += (fwd ? 1 : -1) * (int64_t)w.countsPerSecondAtFull * driveShare * us / PWM_TOP;
      int32_t whole = (int32_t)(w.motorMicroCounts / 1000000);
      w.motorMicroCounts -= (int64_t)whole * 1000000;
      int32_t before = w.encoder;
      w.encoder += whole;
      if (w.hallEdgeAt != INT32_MIN && w.hallIsr) {
        bool crossedFwd = before < w.hallEdgeAt && w.encoder >= w.hallEdgeAt;
        bool crossedBack = before > w.hallEdgeAt && w.encoder <= w.hallEdgeAt;
        if (crossedFwd || crossedBack) {
          w.hallLow = true;
          w.hallIsr();
        }
      }
      if (w.hallLow && (w.encoder < w.hallEdgeAt - 1 || w.encoder > w.hallEdgeAt + w.hallEdgeAtWidth)) {
        w.hallLow = false;
      }
    }
  }
  w.nowUs += us;
}

}  // namespace fake

// ------------------------------------------------------------------------------------------ hw:: seam ---

namespace hw {

inline uint32_t millis() { return (uint32_t)(fake::w.nowUs / 1000); }
inline uint32_t micros() { return (uint32_t)fake::w.nowUs; }
inline void delayMicroseconds(uint32_t us) {
  fake::w.blockedUs += us;
  fake::advanceUs(us);
}

inline void ledInit() {}
inline void ledSet(bool on) { fake::w.led = on; }

inline void enumInit() { fake::w.enumOutPin = false; }
inline bool enumIn() { return fake::w.enumInPin; }
inline void enumOut(bool high) { fake::w.enumOutPin = high; }
inline bool enumOutHigh() { return fake::w.enumOutPin; }

inline void encInit() { fake::w.encoder = 0; }
inline int32_t encRaw() { return fake::w.encoder; }
inline void encZero() { fake::w.encoder = 0; }

inline void hallInit(void (*onFalling)()) { fake::w.hallIsr = onFalling; }
inline bool hallActive() { return fake::w.hallLow; }

inline uint32_t pwmInit() {
  fake::w.pwm[1] = fake::w.pwm[2] = 0;
  return fake::PWM_TOP;
}
inline void pwmWrite(uint8_t channel, uint32_t compare) {
  fake::w.pwm[channel == 1 ? 1 : 2] = compare;
  fake::w.pwmWrites++;
}

inline void adcInit() {}
inline uint32_t adcRead() { return fake::w.adc; }

inline void uid(uint32_t out[3]) {
  for (int i = 0; i < 3; i++) out[i] = fake::w.uid[i];
}
inline uint16_t deviceId() { return fake::w.devid; }

}  // namespace hw

// -------------------------------------------------------------------------------------- bus UART (usart.h) ---

void bus_init(uint32_t) {}
int bus_read() {
  if (fake::w.rx.empty()) return -1;
  uint8_t b = fake::w.rx.front();
  fake::w.rx.pop_front();
  return b;
}
// Blocking like the hardware: returns after the last stop bit.
void bus_write(const uint8_t *p, uint16_t n) {
  fake::w.tx.push_back({fake::w.nowUs, std::vector<uint8_t>(p, p + n)});
  fake::advanceUs((uint32_t)n * fake::BYTE_US);
}

void dbg_init(uint32_t) {}
int dbg_read() { return -1; }
void dbg_write(const uint8_t *, uint16_t) {}
