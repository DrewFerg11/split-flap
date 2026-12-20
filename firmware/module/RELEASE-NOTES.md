+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.2"
status = "Release candidate"
status_details = ["second release candidate", "bench-tested on module boards v0.1 (STM32) and v0.3 (PY32)"]
prerelease_note = "a release candidate: identify now turns the drum. Bench-tested on a 3-row prototype (6 STM32 + 3 PY32); not yet run on a full display."

[bringup]
"Addressing over the ENUM chain (STM32 and PY32)" = "pass"
"Homing on the hall sensor, moves to a flap" = "pass"
"Several modules on one bus (6 STM32 + 3 PY32, three rows)" = "pass"
"Identify: one slow drum turn, back on the same flap" = "pass"
"Updates over RS-485 through the bus bootloader (mixed STM32 + PY32 broadcast)" = "pass"
"Full row on the trunk" = "pending"
+++

## Summary

Firmware for the split-flap module board: an RS-485 slave that is placed by the controller over the ENUM
chain, homes on the hall sensor and moves its drum to the requested flap. One image per chip; every module
of a chip runs the same image.

| Env | Chip / board | Install |
|---|---|---|
| `node-stm32` | STM32G031, boards v0.1/v0.2 | SWD, standalone |
| `node-py32` | PY32F003, board v0.3 | SWD, standalone |
| `boot-stm32` + `app-stm32` | STM32G031 | SWD bootloader, then the application over the bus (`.sfp`) |
| `boot-py32` + `app-py32` | PY32F003 | SWD bootloader, then the application over the bus (`.sfp`) |
| `bridge-stm32` | STM32G031 | SWD: bench RS-485 adapter for the controller |

## Changes in this candidate

- **Identify** (`C_IDENT`) still blinks the LED for 3 s. An idle module now also turns its drum one revolution
  at the slow-zone duty (about 5 s), so it is easy to spot on a full board. A homed module aims at the flap it
  started on, so repeated turns can't drift; the turn stops after 20 s whatever the encoder says. New status
  mode `identify`. A moving module only blinks.

## Upgrading

Modules with the bus bootloader update from the controller: the daily check (or **Check now**) downloads the
images, then **Update outdated** on the Modules page. A module carrying a development build ("dev N") isn't
offered the release automatically; install it from that module's **Firmware** panel.

## Known issues

- Not yet run on a full row or the trunk; tested with nine modules (6 STM32 + 3 PY32) on a three-row bench
  prototype.
- Current sense (ISEN) and jam detection are not enabled yet (#25).
