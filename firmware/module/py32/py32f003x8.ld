/* PY32F003x8: 64 KB flash, 8 KB RAM. Used by the node_py32 build (see ../platformio.ini). */
ENTRY(Reset_Handler)

MEMORY
{
  FLASH (rx)  : ORIGIN = 0x08000000, LENGTH = 64K
  RAM   (rwx) : ORIGIN = 0x20000000, LENGTH = 8K
}

INCLUDE py32f003x8_sections.ld
