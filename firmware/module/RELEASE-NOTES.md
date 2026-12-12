+++
# Notes for this release. The release tag's version must match.
version = "0.1.0-rc.1"
status = "Release candidate"
status_details = ["first module firmware release", "bench-tested on module boards v0.1 (STM32) and v0.3 (PY32)"]
prerelease_note = "the first release candidate, published so other tools (the emulator, the web flasher) can pin a version. Bench-tested only; not yet run on a full display."

[bringup]
"Addressing over the ENUM chain (STM32 and PY32)" = "pass"
"Homing on the hall sensor, moves to a flap" = "pass"
"Several modules on one bus (1 STM32 + 2 PY32)" = "pass"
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

## Known issues

- Not yet run on a full row or the trunk; tested with up to three modules on the controller's bench port.
- Current sense (ISEN) and jam detection are not enabled yet (#25).
