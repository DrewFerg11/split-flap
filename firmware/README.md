# firmware/

Shared firmware: the per-module firmware (motion, homing, calibration, RS-485) and controller
code reused by every application. Application-specific builds live in
[`applications/`](../applications/).

**Releases:** tagged `fw/<target>/vX.Y.Z`. CI builds every firmware release from the tagged
source; binaries are never committed.

| Folder | What |
|---|---|
| [`module/`](module/) | Module board firmware (STM32G031 for boards v0.1/v0.2, PY32F003 for v0.3; RS-485 slave) + the RS-485 bridge build |
| [`bringup/`](bringup/) | Checks for a newly assembled module board, one folder per chip: [`stm32/`](bringup/stm32/) (bring-up firmware: LED, hall, encoder, motor self-test) and [`py32/`](bringup/py32/) (SWD smoke test) |
| [`controller/`](controller/) | Controller firmware (the ESP32-S3 on a controller board; today [controller-rail](../pcb/controller-rail/)): the `sfctl` library, web UI and console |
| [`shared/`](shared/) | Code both ends compile in: [`sfbus.h`](shared/sfbus.h), the RS-485 bus protocol |

## Build names (PlatformIO envs)

The env name is also the release file name (`split-flap-<component>-fw-v<version>-<env>.bin`), the
firmware catalog key, and, on the controller, the name compiled into the image that a controller uses to
find its own updates. Choose it once: a controller can't update itself to an image with a different name.

- **Controller:** `controller`: one image for all three controller boards (rail, direct, mini), which it tells
  apart at boot (`pcb/CONTROLLER-LINEUP.md` §6). The board fixes the ESP module; its chip and memory are in `release.toml` and the board's README.
- **Module:** `<role>-<chip>`: `node-stm32`, `node-py32` (standalone, SWD), `boot-stm32` / `boot-py32`
  (bus bootloader), `app-stm32` / `app-py32` (the application behind it, updated over the bus),
  `bridge-stm32` (bench adapter).
- **Suffixes only when the firmware has to differ:** a board revision that changes pins or the MCU gets
  `-v<rev>` (`controller-v03`, `app-py32-v05`); a board that takes a second MCU option gets that option
  (`controller-c6`). Otherwise revisions share the build, and the revision is recorded in
  `release.toml` and the `.sfp` header.
- Lowercase, hyphens, no dots.

Every env of a component ships in one release (`fw/controller/vX.Y.Z` carries every controller board).

**CI** ([`firmware.yml`](../.github/workflows/firmware.yml)) runs on every PR, for each PlatformIO project
here: `pio test -e native` if the project has an `[env:native]`, then a build of every other env.
Projects with a native env should still set `default_envs` to a board env, so plain `pio run` /
`-t upload` doesn't try to build the tests.
