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
| [`controller/`](controller/) | Default controller (ESP32): the `sfctl` library + a serial bench console |
| [`shared/`](shared/) | Code both ends compile in: [`sfbus.h`](shared/sfbus.h), the RS-485 bus protocol |

Nothing released yet.

**CI** ([`firmware.yml`](../.github/workflows/firmware.yml)) runs on every PR, for each PlatformIO project
here: `pio test -e native` if the project has an `[env:native]`, then a build of every other env.
Projects with a native env should still set `default_envs` to a board env, so plain `pio run` /
`-t upload` doesn't try to build the tests.
