# 07 · Stack y reutilización

Segunda ronda de decisiones, **2 de diciembre de 2026**. Responde a tres preguntas: *¿JUCE 9 y
C++20?*, *¿qué hay en `ABDShared` que sirva?*, *¿sirve el editor de interfaces de Omega?*.

Este documento fija la **tecnología**. El alcance de la fase 1 lo definen `docs/05` y `docs/06`;
aquí no se reabre.

---

## 7.0 Respuesta corta

| Pregunta | Respuesta |
|---|---|
| **C++20** | Sí. No es una propuesta: ya es la norma de `ABDShared` (`set(CMAKE_CXX_STANDARD 20)`) |
| **JUCE 9** | Sí, y no hace falta probarlo: **9.0.3 ya está en disco** y `ABDShared` ya se construyó contra él |
| **¿Y el stack anterior?** | Se retira: no Next, no React Flow, no Web Audio. El motor es C++ y el módulo se escribe una vez |
| **¿Sirve el editor de interfaces de Omega?** | La **app Next.js (50k L)**, no. Pero **sí se rescatan ~8.000 L puras Vanilla TS/CSS** (primitivas de `omega-ui-core`, `PatchCableManager` SVG y `PatchbayMatrix`), más **Monaco oculto bajo demanda** para auditoría y un modo ligero de edición in-situ (ver `docs/08-auditoria-omega-ui.md`) |

---

## 7.1 Los datos, no la opinión

| Dato | Valor | Dónde está |
|---|---|---|
| JUCE instalado como SDK de referencia | **9.0.3** | `D:\desarrollos\juce\modules\juce_core\juce_core.h` |
| JUCE que usan los instrumentos antiguos | 8.0.12 | `ABDEep\JUCE` |
| Cómo resuelve `ABDShared` el SDK | `JUCE_PATH` → `D:/desarrollos/juce` | `ABDShared\CMakeLists.txt` |
| Estándar C++ | 20, obligatorio, sin extensiones | idem |
| Compilador | **Visual Studio 18 2026** BuildTools + CMake 4.4.3 | `vswhere`, `CMakeCache.txt` |
| Última compilación de `ABDShared` contra JUCE 9 | **27 nov 2026, 07:30** | `build_synthcore_tests` + `build\*\*.lib` |
| Proyectos de build de `ABDShared` | 11 directorios | `ABDShared\build*` |

Es decir: la prueba que proponía la versión anterior de este documento **ya está hecha**, aunque no se
hizo para decidir esto. `ABDShared` se configura solo, con tests, y el 27 de noviembre enlazó targets
con `JUCE_PATH=D:/desarrollos/juce`.

Lo único que queda por confirmar es trivial (y está como paso 0 del plan): recompilar hoy
`ABDShared_SynthCore_Tests` y ver `ctest` en verde. Si eso falla, falla por otra cosa, no por JUCE 9.

---

## 7.2 Qué se reutiliza, y a qué nivel

`ABDShared` no es una caja de piezas sueltas: son **tres niveles** distintos, y confundirlos es la
forma más rápida de acabar otra vez con un proyecto de 5 GB.

| Nivel | Qué es | Qué se usa en `ABDModular` |
|---|---|---|
| **1. Bloque DSP** | `DspCore` (89 ficheros), `SynthCore` (84), `DspEffects` (106) | El algoritmo **dentro** del módulo: PolyBLEP, TPT, ADSR, LFO, chorus BBD |
| **2. Contrato + WebUI** | `Contracts/` (schemas), `Components/` (knobs, tema), `Assets/styles/tokens.css`, `WebView2Bridge` | El manifiesto del módulo, el panel, la carátula y el puente con la web |
| **3. Instrumento** | `ISoundEngine` + `SynthEngines` (205 ficheros) | El **modular entero** visto como un instrumento, para integrarlo en `ABDMCX0X` |

**El aviso importante está en el nivel 3.** `ISoundEngine` (`Code/SynthEngines/ISoundEngine.h`) es
una interfaz de **instrumento**, no de módulo:

```cpp
virtual bool renderBlock(float* outL, float* outR, int numSamples) noexcept = 0;  // estéreo
virtual void noteOn(int midiNote, float velocity01, float accent01 = 0.f) noexcept = 0;
```

Estéreo fijo y eventos de nota. Un módulo modular, en cambio, tiene N entradas y N salidas de audio
y CV. **No se implementa `ISoundEngine` por módulo.** Se implementa **una vez**, envolviendo el patch
completo, y esa es precisamente la puerta de entrada a `ABDMCX0X`.

Y hay una segunda consecuencia, buena: si `ISoundEngine` ya es JUCE-free, el motor del modular
también puede serlo. JUCE queda en el host (ventana, WebView2, plugin) y en los adaptadores, no en
los núcleos DSP.

---

## 7.3 El editor de interfaces de Omega: qué se queda

Lo que hay: `ABDOmegaUnified/web/src/features/manifest-editor`, **376 ficheros de producción y 76 de
test** (49.947 + 20.903 líneas) de React + Next, con un núcleo serio (`document`, `workbench`,
`diff`, `history`, `diagnostics`) y un inspector por tipo de widget. En el lado nativo,
`OmegaMainEditor.h` son **1 KB**: un `AudioProcessorEditor` que solo contiene un componente WebView.
Todo el editor vive en la web.

**No se adopta como aplicación.** Meter una app Next entera dentro de un plugin es el peso que
impidió que llegara a producción. **Sí se rescatan tres cosas, y ninguna es la app:**

| Pieza | Qué se lleva | Destino |
|---|---|---|
| Formato `.acemm` | `params` con rango, defecto, exponente y `choices`; `ports` con dirección y tipo; `ui.layout` | `specs/modules/<id>.json` (`ModuleSpec`) |
| Primitivas y cables | ~5.500 L de controles/chasis, ~1.900 L de `PatchCableManager` y ~650 L de `PatchbayMatrix`, en Vanilla TS/CSS | `WebUI/src/core-ui/`, `WebUI/src/cables/`, `WebUI/src/patchbay/` |
| Monaco | Editor oculto, *lazy-load*, para auditar specs, `.abdmod`, `faceplate.json` y `.axp`/`.pd` | `WebUI/src/audit-drawer/` |

El modo de edición de carátula in-situ (fase 2) se construye sobre el mismo DOM y el mismo
`PanelRenderer`, no sobre el editor externo. La matriz exacta de rescate está en
`docs/08-auditoria-omega-ui.md`.

### El hallazgo que explica el fracaso anterior

El VCO tiene los mismos 8 parámetros declarados **tres veces** (y dos listas dentro del `.cpp`):

| Fichero | Qué declara | Ejemplo |
|---|---|---|
| `vco.acemm` | params + UI | `coarse: { label: Coarse, min: -12, max: 12, ... }` |
| `vco.contract.json` | params + ports | `{ "id": "coarse", "min": -12, "max": 12, ... }` |
| `vco.cpp` | macros `OMEGA_PARAM(...)` **y** `enum ParamId` | `kParamCoarse = 1`, `kParamDrift = 7` |

Ninguna de las listas está mal. El problema es que hay tres ficheros y cuatro listas. El día que se
añade un parámetro hay que acordarse de todos los sitios, y el compilador no avisa si olvidas uno:
el `.cpp` sigue leyendo por índice.

**Regla para `ABDModular`:**

```
specs/modules/vco.json        ← el único sitio donde se declara el módulo
        │
        ├─ generate (build) → Source/Generated/vco.gen.h   (C++: ids, rangos, puertos)
        ├─ generate (build) → WebUI/src/generated/vco.ts   (UI: panel, paleta, inspector)
        ├─ generate (build) → vco.axo                      (fase 3: code.* del objeto)
        └─ validate (build) → specs/schema/module.schema.json
```

Los ficheros de `generated/` son artefactos: se borran, se regeneran, no se editan. El generador es
`scripts/generate_registry.mjs` (unas 100 líneas de Node). Los generadores de LUT siguen en
`ABDShared/Contracts/generators`; el registro de módulos es específico de `ABDModular`. Si un
parámetro no está en el `ModuleSpec`, no existe.

Esto es lo que el editor de Omega estaba a punto de conseguir y no llegó a hacer: tenía el formato,
pero el C++ seguía llevando su propia lista a mano.

---

## 7.4 La forma: C++ manda, la web dibuja

Con JUCE + WebView2 aparece el mismo riesgo de duplicación, pero en el estado: el patch podría vivir
en JS y en C++ a la vez. Se corta de raíz:

```
        ┌─────────────────────────┐        ┌──────────────────────────┐
        │  WebView2 (UI)          │        │  C++ (motor)             │
        │  canvas, knobs, paleta  │        │  patch, grafo, audio     │
        │                         │        │                          │
        │  intents ───────────────┼───────►│  addModule / connect /   │
        │  (órdenes)              │        │  setParam / move         │
        │                         │◄───────┼── snapshot (estado)      │
        │  pinta el snapshot      │        │  métricas (RMS, CPU)     │
        └─────────────────────────┘        └──────────────────────────┘
```

- **La verdad del patch está en C++.** El JSON en disco lo escribe y lo lee C++.
- **La web no guarda estado del patch.** Recibe un snapshot, lo pinta, y manda intenciones.
- **Los knobs no escriben en el audio.** Mandan `setParam`; C++ aplica con rampa.
- **Los medidores no se piden.** C++ publica en un ring buffer lock-free (ya existe:
  `Code/Scope/SpscRingBuffer`) y la UI lo vacía en su `requestAnimationFrame`.

Si se invierte esto —el patch en JS y C++ leyéndolo— vuelven a existir dos grafos, dos validaciones y
dos formas de romperse. Es el patrón de `ABDOmegaUnified` con otro nombre.

---

## 7.5 El ABI del módulo (con soporte de cables polifónicos VCV `1..16` canales)

Es la decisión que sobrevive a todo lo demás, porque permite arrancar en 1 voz en Fase 1 y activar polifonía de hasta 16 voces sin redibujar el patch ni cambiar la interfaz de los módulos:

```cpp
// Source/Core/ModuleAbi.h  — freestanding: sin JUCE, sin STL dinámica, sin heap
namespace abd::axmod {

inline constexpr int kMaxPolyChannels = 16;

struct PortBus
{
    float* channels[kMaxPolyChannels] {}; // en mono solo se usa channels[0]
    int numChannels = 1;                  // 1..kMaxPolyChannels
};

}
```

Cada módulo implementa `prepare(sampleRate)`, `reset()`, `setParam(id, value)` (rampa interna) y `process(inBuses, outBuses, numSamples) noexcept`. Cuando `numChannels == 1` (toda la Fase 1 y cualquier patch monofónico / exportado plano a Axoloti), el bucle recorre un único canal contiguo sin sobrecoste.

Cuatro reglas, y no son negociables:

1. **Sin JUCE, sin STL, sin excepciones, sin `new`, sin IO.** Solo `<cmath>`, `<cstdint>` y arrays.
2. **`prepare` / `reset` / `setParam` / `process`.** Nada más. Si un módulo necesita otra llamada,
   no es un módulo.
3. **Estado en la clase, tamaño fijo.** Memoria dinámica = no es un módulo.
4. **El `#ifdef` vive en el adaptador, nunca en el core.**

El adaptador de Axoloti convierte `frac32` a float por bloque, llama a `process` y vuelve a convertir:
unas 20 líneas por módulo, escritas una vez y reutilizadas. El código que suena en el plugin es
**literalmente** el que suena en la placa.

---

## 7.6 JUCE 9: lo que hay que mirar

| Cambio en 9 | ¿Nos toca? |
|---|---|
| **MinGW ya no se soporta** (Windows = MSVC) | No: aquí hay VS 18 2026 |
| **`Drawable` deja de derivar de `Component`** | Solo si se usa `Drawable` en la UI nativa; con WebView2, no |
| **SVG por lunasvg, fuentes variables** | A favor: carátulas e iconos |
| **Multi-touch en Windows/Linux** | Para una versión táctil, más adelante |
| **C++ mínimo 17** (20 obligatorio solo con `JUCE_USE_WINDOWS_MIDI_SERVICES`) | Irrelevante: usamos 20 igual |

**Del grafo de JUCE no se usa `AudioProcessorGraph`.** Existe y funciona, pero está pensado para
`AudioProcessor`, y nuestros módulos no lo son. Un grafo propio son ~200 líneas (orden topológico,
buffers, suma en los cables) y es el mismo modelo que hay que emitir al `.axp`. Menos capas, no más.

**Un solo target, tres productos.** `juce_add_plugin(... FORMATS Standalone VST3)` da standalone y
VST3 del mismo binario; la integración en `ABDMCX0X` es el adaptador de `ISoundEngine` (§7.2). No
son tres proyectos: es uno con tres puertas.

---

## 7.7 Licencias (una trampa evitada a tiempo)

| Proyecto | Licencia | Qué se puede hacer |
|---|---|---|
| **Ksoloti** | GPL-3.0 | Leer el formato y usar el binario. **No enlazar** código en un producto cerrado |
| **NoiseCraft** | **GPL-2.0** | **Solo lectura.** Su canvas es la referencia de interacción, no una fuente de código |
| **Patchcab** | MIT | Se podría reutilizar, pero es Svelte + Tone.js: no encaja con C++/WebView2 |

NoiseCraft estaba en la lista como "referencia para el canvas" desde `docs/06`. Sigue siéndolo, pero
con esta frase delante: **se mira, no se copia**. Un editor de patches propio en canvas 2D no es
caro; heredar GPL en la suite, sí.

---

## 7.8 Decisiones

| # | Decisión | Estado |
|---|---|---|
| D10 | Stack nativo: **JUCE 9.0.3 + C++20 + `ABDShared/Code`** | Tomada (detalle de D4 del README) |
| D11 | El módulo = **core freestanding + adaptadores** (ABI de §7.5) | Tomada |
| D12 | **Un `ModuleSpec` JSON por módulo** (`specs/modules/<id>.json`); el resto se genera | Tomada |
| D13 | **C++ es la única verdad del patch**; la web pinta y pide | Tomada |
| D14 | Grafo de audio propio, **sin `AudioProcessorGraph`** | Tomada |
| D15 | UI: **Vite + TypeScript/ES modules** dentro de WebView2, sin Next, sin React | Tomada |
| D16 | Un target `juce_add_plugin` con `Standalone` + `VST3`; integración vía `ISoundEngine` | Tomada |
| D17 | El `.axo` sale del mismo `ModuleSpec` (fase 3) | Tomada |
| D18 | El generador vive en **`ABDModular/scripts/generate_registry.mjs`**, no en `ABDShared` | Tomada (a escribir) |

**Por qué Vite + TypeScript y no Next/React (D15):** Vite compila el bundle que se sirve desde
memoria en producción y da HMR en desarrollo; el runtime es vanilla + ES modules, sin framework. Es
el mismo stack que `ABDShared/Components` (vanilla + ES modules). React obligaría a mantener dos
stacks de UI en la suite, que es justo lo que ya pasó. El editor de Omega en React se lee como
referencia, no se arrastra.

---

## 7.9 Qué cambia respecto al borrador web inicial

`docs/05` y `docs/06` están actualizados con este stack y con el resultado de la auditoría `docs/08-auditoria-omega-ui.md`:

| Borrador descartado | Arquitectura aprobada |
|---|---|
| Next 16 + React 19 + Tailwind 4 | **JUCE 9.0.3 + `WebView2` + TS/ES modules + `tokens.css`** |
| Lienzo de cajas con React Flow | **Rack Eurorack real (`Auto-Faceplate` Moog/Doepfer + primitivas rescatadas + `PatchCableManager` SVG)** |
| Editor externo de 50k líneas | **Modo edición de carátula in-situ sobre el mismo DOM + Monaco oculto (lazy-load) para auditoría** |
| Audio: Web Audio, un worklet JS por módulo | **Audio: core C++20 freestanding por módulo (`ABDShared`) + grafo propio + envoltorio `ISoundEngine`** |
| Estado: `zustand` en JS | **Estado: C++ es la única verdad del patch; `WebView2` manda intenciones y pinta snapshots** |
| Módulo: `spec.ts` + `processor.ts` (dos DSP) | **Módulo: spec única + `core.h` C++ + perfiles `exportProfile` para `.abdmod`, `.axp` y `.pd`** |
| Export `.axp` / `.pd` (fase 1) | Igual; el `.axo` sale del mismo `ModuleSpec` (fase 3) |
