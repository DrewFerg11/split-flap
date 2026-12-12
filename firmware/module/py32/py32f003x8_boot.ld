/* PY32F003x8 bus bootloader (boot-py32): the first 8 KB of flash. The last 8 bytes of RAM are the
   application-to-bootloader mailbox (include/boot_py32_layout.h), so RAM stops short of them. */
ENTRY(Reset_Handler)

MEMORY
{
  FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 8K
  RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 8184
}

INCLUDE py32f003x8_sections.ld
