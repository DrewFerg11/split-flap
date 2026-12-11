/* PY32F003x8 relocated application (node-v03): the slot after the bootloader, up to the metadata page at
   0x0800F800. The last 8 bytes of RAM are the bootloader mailbox (include/boot_py32_layout.h). */
ENTRY(Reset_Handler)

MEMORY
{
  FLASH (rx)  : ORIGIN = 0x08002000, LENGTH = 55296
  RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 8184
}

INCLUDE py32f003x8_sections.ld
