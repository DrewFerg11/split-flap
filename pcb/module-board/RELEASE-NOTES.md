+++
# Notes for this release. The release tag's version must match.
version = "0.3"
status = "Prototype"
status_details = ["ordered 2026-11-30 (10 boards, JLCPCB Economic PCBA); all 10 pass the SWD smoke test (2026-12-09)", "3 boards run on controller v0.1 #1 (2 with 33 mm motors) on 2026-12-10; the J3 ZH motor cable is not yet tested", "current sense (ISEN) reads 0 mA on the PY32 boards and reverse polarity is untested"]
prerelease_note = "built and bench-tested: power, SWD, RS-485, ENUM chain, motor, hall, encoder and bus updates pass on 3 boards. Current sense reads 0 mA during moves (the STM32 module read 36 mA), so do not rely on the current limit yet; reverse polarity is untested."

[bringup]
"Power (12 V in, 3.3 V rail)" = "pass"
"SWD flash" = "pass"
"LED, UART, watchdog" = "pass"
"RS-485 (bridge + modules)" = "pass"
"Bus enumeration (ENUM chain)" = "pass"
"Motor drive" = "pass"
"Hall sensor (homing)" = "pass"
"Encoder" = "pass"
"Motor on J3 with a ZH cable" = "pending"
"Bus bootloader and updates" = "pass"
"Motor current sense (ISEN)" = "pending"
"Reverse-polarity blocking" = "pending"
+++

## Summary

The same module board as v0.2 with a PY32F003F18P6TU (about $0.80 less per board) in place of the
STM32G031, kept as close to v0.2 as the MCU allows. A PY32F003 drives a 12 V N20 encoder motor
through a DRV8870, homes on an A3144 hall sensor, and talks RS-485 to a single ESP32 controller.
Boards chain module to module through right-angle headers on the board edges, and the hall connector
and pinout are the same as on the SplitFlap v5.1 board, so existing sensor leads plug in.

Changes from v0.2:

- **MCU:** STM32G031F8P6 becomes PY32F003F18P6TU (TSSOP-20, pinout 1 of the F003: the digit after
  `F` selects the pinout, so the exact order code matters). 24 MHz internal clock, 16-bit timers.
- **Pin map:** each signal leaves U2 on the side facing its part. RS-485 on USART2 (PA2/PA3), DE on
  PA4 as a GPIO; ISEN on PA5; hall on PA12; encoder on TIM3 (PA6/PA7); motor PWM on TIM1_CH3 and
  TIM14_CH1; debug UART on USART1. SWD on J6 as before.
- **New parts:** R16 (BOOT0 pull-down, so the chip always starts its own firmware) and R17 (pull-up on
  the transceiver's RO).
- **D1, DZ1:** JLC Preferred listings of the same types and packages (SMAJ18A, BZT52C10).
- **Motor-driver layout:** R7, the current-sense shunt, sits beside U4 pin 7 and C10, a VM bypass,
  beside pin 5. The routed path from U4's ISEN pin to R7 was about 21 mm in the first v0.3 layout
  (about 11 mm in v0.2); it is now about 3 mm. That copper added to the 330 mΩ shunt and ran noise
  into the current-sense node. C10 now joins the VM stub with no vias.
- **Silkscreen:** references centred above their parts (or beside upright ones), none hidden; C1's
  label sits outside the capacitor so it stays visible once fitted.
- **Unchanged:** outline, J1–J6 and their pinouts, power and protection, DRV8870, GM3085E, HT7533,
  hall and encoder inputs. 24 BOM lines, 43 placed by JLC, C1 hand-soldered.
- **ENUM input:** R5, the pull-down on ENUM_IN, is 100 k instead of 10 k. With 10 k the MCU pin saw only
  10/11 of the driven level and each module loaded the shared ENUM wire with 11 k, which leaves little
  margin against the 2.31 V input-high threshold at 21 rows. With 100 k the chained level is about 3.2 V.
- **Fab files:** JLC rotation for J5 is +270 (its slot faces the board interior).

Programming is over SWD on J6 with a CMSIS-DAP probe (WCH-LinkE in ARM mode, or a DAPLink); an
ST-Link clone does not work with the PY32.

## Known issues

- v0.3 was ordered on 2026-11-30 (10 boards, JLCPCB Economic PCBA). All ten passed the SWD smoke test on
  2026-12-09. On 2026-12-10, three boards (two with 33 mm motors) were chained on controller v0.1 #1 and
  tested: 3.3 V rail, RS-485 at 250 kbaud (enum, ping, commands), ENUM placement at positions 0, 1 and 2
  (including through a module in its bootloader), motor drive (self-test passes on both motor boards, homing
  on the hall edge lands on the blank flap, moves land within a few counts), the encoder (10,855 counts per
  revolution; three turns within 15 counts), and the bus bootloader (SWD install, update, revert, erase and
  recovery, an interrupted update, and a mixed STM32 + PY32 broadcast). Firmware: `firmware/module/` (`src/py32/`).
- **Current sense (ISEN) is not verified.** The PY32 boards report 0 mA peak during moves, where the STM32
  module showed 36 mA. The likely cause is the PY32 ADC reading, not the board; check it before relying on the
  module current limit.
- Not yet tested: Q1 blocking a reversed 12 V plug.
- Before plugging a hall cable into a new board, check that J5's open slot faces the board interior
  (as on v0.1; v0.1 was uploaded with the wrong J5 rotation and JLC corrected it). The plug is keyed to the
  housing, so a J5 soldered 180° off would still accept it but put +12 V on the signal pad.
- JP1 (the 120 Ω terminator header) is not in the BOM; the bus is terminated at the two trunk ends
  only (120 Ω at the host, and JP1 bridged with a shunt on the one module at the far end of the trunk),
  so one JP1 per display, not one per row.
- Check U2 and U3 under a magnifier on new boards: one v0.1 board had U2 pin 20 unsoldered.
- Hall input: a wiring fault that puts 12 V on the signal pin is limited only by R14; the PY32's
  absolute maximum on a pin is VCC + 0.3 V. Sensors are wired one way, so v0.3 does not clamp it.
- The 3.3 V regulator (SOT-89) has little thermal margin at the 60 mA worst case; temperature is to
  be measured on the first boards.
- SMAJ18A clamps at 29.2 V, above the 28 V absolute maximum of a bare A3144-family sensor. Connection
  transients on v0.1 boards have caused no damage in bench use; scope the supply at connection on the
  final setup to close this.

See `design/DESIGN-v0.3.md` for the pin map, the reasoning, and the changes that were considered
and left out.
