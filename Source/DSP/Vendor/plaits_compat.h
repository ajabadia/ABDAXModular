#pragma once

// Shims que el codigo del firmware necesita fuera del STM32. El comparador de
// referencia (build-headless/ref/compare) usa exactamente los mismos ajustes:
// TEST=1 elige las versiones portables de Clip16/Sqrt en stmlib/dsp/dsp.h,
// _USE_MATH_DEFINES expone M_PI y __attribute__ se anula para MSVC.

#ifndef TEST
#define TEST 1
#endif

#ifndef _USE_MATH_DEFINES
#define _USE_MATH_DEFINES
#endif

#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif

#if defined(_MSC_VER)
#define __attribute__(x)
#endif
