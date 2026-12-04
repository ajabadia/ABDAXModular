# 18 · Estrategia DSP Compartido (C++20 JUCE ↔ Ksoloti `.axo` y Cantera Pure Data)

> Contrato técnico para portar módulos propios y algoritmos rescatados de Pure Data hacia doble compilación: plugin **JUCE 9 / WASM** y objetos personalizados **`.axo` en Ksoloti 1.1.0 (STM32F429)**. Complementa [11 · Estándares ABDShared](11-estandares-abdshared-y-modularidad-dsp.md) y [17 · Diseño Motor DSP](17-diseno-motor-dsp-y-cmake-fase1.md).

---

## 18.1 Contrato de Núcleos C++20 Portables a Ksoloti (`float`-only)

Todo primitivo nuevo que aspire a compartir código 1:1 entre [`Source/DSP/`](../Source/DSP/) y un objeto `.axo` futuro debe cumplir estas cuatro reglas sobre arquitectura **ARM Cortex-M4F (STM32F429)**:

1. **Aritmética `float` estricta (32 bits FPU hardware) y topología TPT / SVF:**
   - El STM32F429 tiene FPU de precisión simple (`float`), pero emula `double` por software disparando el consumo de CPU.
   - Usar siempre `float`, `sinf` / aproximaciones polinómicas rápidas y literales con sufijo `f` (`0.5f`, nunca `0.5` ni `M_PI` en `double`).
   - En filtros que deban correr en `float` sin degradarse en graves, preferir topologías **TPT (Topology-Preserving Transform / ZDF)** o **variables de estado (SVF)** en lugar de Direct Form I/II, evitando error de cuantización a frecuencias bajas tanto en `x86_64`/WASM como en Cortex-M4F.
   - Mantener los `.hpp` portables en un **subconjunto C++ embebido limpio** (compatible tanto con `C++20` de JUCE 9 como con `arm-none-eabi-g++` de Ksoloti: sin `<vector>`, excepciones, RTTI ni `<cmath>` pesado).
   - Los módulos existentes en `ABDShared/Code/` que dependan de precisión `double` no se reescriben sin necesidad: en Oleada 3 se evalúa caso a caso si tienen mapeo stock aproximado en Axoloti/Ksoloti, versión `desktop_only` o reimplementación `float` dedicada para `.axo`.
2. **Sub-bloque de 16 muestras y `k-rate = 3 kHz`:**
   - [`PortBus::kSubBlockSize = 16`](../Source/DSP/Core/PortBus.h#L13) coincide 1:1 con `BUFSIZE = 16` de Axoloti/Ksoloti (`48.000 Hz / 16 = 3.000 Hz` de tasa de control).
   - Ningún algoritmo nuevo puede asumir buffers fijos de `64` muestras; todos los lazos DSP y suavizados de control operan parametrizados sobre bloques de `16` muestras (`3 kHz`).
3. **Presupuesto de memoria SRAM vs. SDRAM:**
   - Estado caliente de voz, coeficientes de filtro y variables de control deben ser compactos (`<= 256 KB` de SRAM compartida en MCU) y **0 asignaciones dinámicas (`new`/`malloc`)**.
   - Tablas de onda grandes, buffers de *delay* largos o difusores de *reverb* deben ubicarse en los **`8 MB` de SDRAM** externa cuando se empaqueten en `.axo`.
4. **Puente Q27 ↔ `float` en la frontera `.axo` (`1 << 21` y `1 << 27`):**
   - Internamente el núcleo `.hpp` procesa bloques fijos de `16` muestras en `float` normalizado (`[-1.0f, +1.0f]` audio/CV o `[0.0f, +1.0f]` unipolar), idéntico a `PortBus`.
   - El *wrapper* XML `.axo` encapsula únicamente la conversión Q27 ↔ `float` en `<code.krate>` / `<code.srate>`:
     - **Entrada (`inlet_*` / `param_*` → `float`):** dividir el `int32_t` Q27 por `2097152.0f` (`1 << 21`) para escala física de Ksoloti `[-64.0f, +64.0f)`, o por `134217728.0f` (`1 << 27`) si el núcleo espera rango normalizado `[-1.0f, +1.0f)`.
     - **Salida (`float` → `outlet_*`):** escalar por `134217728.0f` (`1 << 27`) con saturación hardware `__SSAT((int32_t)(out * 134217728.0f), 28)` (o *clamp* en `[-1.0f, +1.0f]`) antes de escribir en `outlet_*`.

5. **Distribución compartida (`KsolotiLib/abdsynths/dsp_core/`) e `<includes>`:**
   - Para no duplicar código al editar filtros o *wavefolders*, las cabeceras `.hpp` compatibles con embebido se enlazan o sincronizan desde CMake hacia `KsolotiLib/abdsynths/dsp_core/` y el `.axo` las importa con `<includes><include>./dsp_core/...</include></includes>` (el patrón nativo de Ksoloti).

---

## 18.2 Dos Perfiles Explícitos de Exportación `.axp` y Flag `has_custom_axo`

Para no obligar al usuario final a instalar librerías personalizadas salvo que busque fidelidad 1:1 de módulos propios ABD, el exportador `.axp` distingue dos estrategias conmutable por metadato (`export.axoloti.customObject` / flag `has_custom_axo` en `.module.json`):

| Perfil | Objetos emitidos en `.axp` | Ventaja | Trade-off |
| :--- | :--- | :--- | :--- |
| **Estándar (`stock`, Oleada 1–2)** | Solo fábrica (`axoloti-factory` / `ksoloti-objects`) | Abre y compila en cualquier Ksoloti `1.1.0` limpio sin descargas adicionales | Timbre equivalente según objeto stock; módulos exclusivos de escritorio quedan `desktop_only` |
| **Pack ABD (`abdsynths/*.axo`, Fase 3)** | Objetos propios `.axo` compilados desde `.hpp` `float`-only | Paridad sonora exacta 1:1 entre VST3/WASM y placa Ksoloti | Requiere añadir la ruta de objetos `abdsynths/` en Preferencias de Ksoloti |

Los módulos de telemetría visual pura sin salida sónica alterada (`vu_scope`, futuro `midi_monitor`) se catalogan como `visual_thru` / `visual_tap`: **no bloquean la exportación `.axp`**, sino que se puentean o se omiten automáticamente salvo modo diagnóstico explícito.

---

## 18.3 Pure Data (Vanilla / ELSE / Cyclone) como Cantera DSP

- **Qué rescatar y licencias:**
  - **Pd Vanilla (`d_osc.c`, `d_filter.c`, `d_delay.c`, `bob~`):** licencia **BSD 3-Clause**, compatible con proyectos comerciales cerrados conservando el aviso de copyright original en la cabecera del `.hpp`.
  - **Librería ELSE (Porres) / Cyclone:** cantera excelente para *wavefolders*, generadores caóticos, cuantizadores y relojes probabilísticos. **Regla obligatoria:** aunque el grueso es BSD/MIT, revisar siempre la cabecera individual del `.c` antes de portar la ecuación por si un objeto concreto arrastra código GPL o de terceros con restricciones.
- **Qué descartar:** no utilizar `hvcc` (*Heavy Compiler*) como puente hacia Ksoloti, ya que genera código C++ acoplado a otro *runtime* y bloques propios sin encaje limpio en `.axo` modulares individuales.
- **Adaptación obligatoria al portar desde Pd:**
  1. Sustituir `t_sample` / literales `double` por **`float` estricto (`0.5f`)** para FPU de STM32F429.
  2. Desacoplar la suposición clásica de Pd de **bloques de `64` muestras (`750 Hz` k-rate a `48 kHz`)** y recalibrar coeficientes/envolventes a **`16` muestras (`3 kHz` k-rate)** en [`PortBus::kSubBlockSize`](../Source/DSP/Core/PortBus.h#L13).
  3. Encapsular el algoritmo resultante en un `.hpp` puro sin dependencias externas en `Source/DSP/Primitives/` (promovible a `ABDShared/Code/`) antes de generar el adaptador `PortBus` y, en Fase 3, su `.axo`.
