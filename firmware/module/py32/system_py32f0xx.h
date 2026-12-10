// Minimal stand-in for Puya's system_py32f0xx.h, which py32f003x8.h includes. The clock setup itself is in
// src/py32/system_py32.cpp (24 MHz HSI, no HAL).
#pragma once
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

extern uint32_t SystemCoreClock;
void SystemInit(void);

#ifdef __cplusplus
}
#endif
