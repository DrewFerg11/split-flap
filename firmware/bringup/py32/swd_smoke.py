"""SWD smoke test for the PY32F003 module board (v0.3). Needs no firmware on the board.

Checks: SWD connect, chip ID, flash read, SRAM write/read, then blinks the LED (PB5) 5 times.
Writes nothing to flash.

    pip install pyocd
    pyocd pack install py32f003
    python swd_smoke.py
"""
import time

from pyocd.core.helpers import ConnectHelper

TARGET = "py32f003x8"
RCC_IOPENR = 0x40021000 + 0x34
GPIOB_MODER = 0x50000400 + 0x00
GPIOB_IDR = 0x50000400 + 0x10
GPIOB_BSRR = 0x50000400 + 0x18
RCC_CSR = 0x40021000 + 0x60
DBGMCU_IDCODE = 0x40015800
FLASH_BASE = 0x08000000
SRAM_BASE = 0x20000000
LED_PIN = 5  # PB5

with ConnectHelper.session_with_chosen_probe(target_override=TARGET) as s:
    t = s.target
    t.halt()
    print("1. SWD connect OK, core halted, PC = 0x%08X" % t.read_core_register("pc"))
    print("2. DBGMCU IDCODE = 0x%08X" % t.read32(DBGMCU_IDCODE))

    words = t.read_memory_block32(FLASH_BASE, 4)
    blank = all(w == 0xFFFFFFFF for w in words)
    print("3. Flash start: %s  (%s)" % (" ".join("%08X" % w for w in words),
                                       "blank" if blank else "has data"))

    t.write32(SRAM_BASE, 0xA5A55A5A)
    print("4. SRAM write/read:", "OK" if t.read32(SRAM_BASE) == 0xA5A55A5A else "FAIL")

    t.write32(RCC_IOPENR, t.read32(RCC_IOPENR) | (1 << 1))  # GPIOB clock
    moder = t.read32(GPIOB_MODER)
    t.write32(GPIOB_MODER, (moder & ~(3 << 2 * LED_PIN)) | (1 << 2 * LED_PIN))
    print("5. Blinking the LED (PB5) 5 times, watch the board...")
    out_mode = (t.read32(GPIOB_MODER) >> 2 * LED_PIN) & 3 == 1
    for i in range(5):
        for level in (1, 0):
            t.write32(GPIOB_BSRR, 1 << (LED_PIN + (0 if level else 16)))
            time.sleep(0.4)
            is_out = (t.read32(GPIOB_MODER) >> 2 * LED_PIN) & 3 == 1
            pin = (t.read32(GPIOB_IDR) >> LED_PIN) & 1
            if not (is_out and pin == level):
                print("   blink %d: PB5 %s, pin reads %d (expected %d)%s" % (
                    i + 1, "output" if is_out else "NOT output", pin, level,
                    "  -> chip reset? check power/wires" if out_mode and not is_out else ""))
    print("   RCC_CSR reset flags = 0x%08X" % t.read32(RCC_CSR))
    t.write32(GPIOB_MODER, moder)
    t.reset()
    print("Done, core reset.")
