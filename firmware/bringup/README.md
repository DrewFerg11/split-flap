# bringup

Checks for a newly assembled module board, before it gets the [module firmware](../module/). One folder per
chip:

| Folder | Board | What |
|---|---|---|
| [`stm32/`](stm32/) | module board v0.1 / v0.2 (STM32G031) | bring-up firmware over ST-Link: LED, hall, encoder, motor self-test, RS-485 driver test |
| [`py32/`](py32/) | module board v0.3 (PY32F003) | SWD smoke test over a Pico debug probe (no firmware needed) |
