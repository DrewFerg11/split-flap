// Hardware seam for the module firmware: everything src/node.cpp needs from the chip, in one small header.
//
// node.cpp (the bus protocol handling, motion control, homing, self-test and LED logic) calls only these
// functions, plus the bus UART functions in src/usart.h. Two implementations exist:
//   src/hw_stm32.cpp          the STM32G031 board: GPIO, TIM2 encoder, TIM3 PWM, EXTI hall, ADC (the code that
//                             used to sit inside node.cpp, moved unchanged)
//   test/support/hw_fake.h    a software fake for the unit tests on the PC
// A host-side simulation provides a third implementation to run node.cpp against a model of the motor.
//
// Contracts every implementation keeps:
//   - Time is a 32-bit millisecond / microsecond count that wraps; the firmware only subtracts it.
//   - delayMicroseconds() blocks the caller for that long and time passes meanwhile: bytes keep arriving on
//     the bus and queue for bus_read(), and the hall interrupt can fire. The module blocks inside handlers
//     (a 500 us reply delay; an enumeration reply waits up to 14 ms), so a simulation must advance its clock
//     and deliver received bytes from inside this call.
//   - The hall callback runs in interrupt context: it may preempt loop() at any point and may call encRaw().
//   - Nothing here allocates or uses locks.
#pragma once
#include <stdint.h>

namespace hw {

// ---- time ------------------------------------------------------------------------------------------------
uint32_t millis();
uint32_t micros();
void delayMicroseconds(uint32_t us);

// ---- status LED (active high) ----------------------------------------------------------------------------
void ledInit();
void ledSet(bool on);

// ---- ENUM chain pins -------------------------------------------------------------------------------------
// ENUM_IN is an input with a pull-down. ENUM_OUT is an output that is low after enumInit() and until the module
// is placed.
void enumInit();
bool enumIn();
void enumOut(bool high);
bool enumOutHigh();          // the level ENUM_OUT is driven to (read back from the output latch)

// ---- quadrature encoder ----------------------------------------------------------------------------------
// A free-running 32-bit count of both edges of both channels. The firmware applies direction itself.
void encInit();
int32_t encRaw();
void encZero();

// ---- hall sensor (active low: low = magnet at the sensor) -------------------------------------------------
// hallInit() configures the pin and calls onFalling on every falling edge, in interrupt context.
void hallInit(void (*onFalling)());
bool hallActive();

// ---- motor drive: two PWM channels, 20 kHz --------------------------------------------------------------------
// pwmInit() starts both channels at zero compare and returns the period in timer ticks, the value that means
// "output held high for the whole period". pwmWrite() sets one channel's compare value (channel 1 or 2),
// 0..period.
uint32_t pwmInit();
void pwmWrite(uint8_t channel, uint32_t compare);

// ---- motor current sense ---------------------------------------------------------------------------------
// 12-bit reading (0..4095) of the sense-resistor voltage, 3.3 V full scale.
void adcInit();
uint32_t adcRead();

// ---- identity --------------------------------------------------------------------------------------------
void uid(uint32_t out[3]);   // the 96-bit unique ID
uint16_t deviceId();         // the chip's device ID (DBGMCU_IDCODE DEV_ID)

// ---- reset -----------------------------------------------------------------------------------------------
[[noreturn]] void systemReset();   // a software reset of the whole chip

}  // namespace hw
