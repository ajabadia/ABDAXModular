# ABDAXModular

> Sintetizador modular virtual de la suite **ABDSynths** (**JUCE 9.0.3** + **`WebView2`** + **`ABDShared`**), con estética Eurorack/Moog/Doepfer en filas `3U` dinámicas, cables polifónicos estilo VCV, edición de carátulas in-situ, cajón oculto de auditoría Monaco y exportación inteligente a **Axoloti/Ksoloti (`.axp`)** y **Pure Data (`.pd`)**.

- **Repositorio oficial:** [github.com/ajabadia/ABDAXModular](https://github.com/ajabadia/ABDAXModular.git)
- **Estado:** **Fases 1, 2 y 4 completadas; Fase 3 en expansión (`131` módulos / `470` parámetros — 2026-12-04).** Motor C++20 dual (**JUCE 9.0.3 VST3 + Standalone `WebView2`** y **WASM `AudioWorklet` + `WebMIDI`**) con `81` módulos `portable` para Ksoloti/Axoloti, `48` `desktop_only` y `2` `visual_thru`; `SynthNavBar`, `@abdsynths/midi-keyb`, superficies `ABDMCx0x` (`16 Pads`, `ChordMemory`, `Arpeggiator`, `PianoRoll`, `PerformanceDeck` + MIDI Learn), **16 Macros VST3**, `SettingsModal` (`workingDirectory` + carga dinámica de módulos), `BankManager` (`factory_essentials` + `ksoloti_portable_showcase`, `15` patches en `specs/fixtures/`), **Drag & Drop universal** (`.abdmod`, `.abdmodbank`, `.axp`, `.axs`, `.pd`), exportación/importación `.axp` y `.pd` con round-trip, **Cajón Monaco** web-only lazy-load (`Ctrl+Alt+M`) y carátulas `"ui"` conectadas con `ABDOmegaEditor`.

---

## Qué es `ABDAXModular`

El intento anterior (`ABDOmegaUnified`) demostró que las primitivas gráficas y el DSP eran buenos, pero naufragó por mantener **dos motores de audio**, **tres motores de pintado de paneles**, la bifurcación `1U` vs `3U` y **tres fuentes de verdad por módulo** a lo largo de 106.506 líneas.

`ABDAXModular` nace desde cero dentro del ecosistema real de `ABDSynths`:

- **Un único motor de audio C++20 en tiempo real** sobre **JUCE 9.0.3** (`D:/desarrollos/juce`), compilando **VST3** y **Standalone** y reutilizando `ABDShared/Code` (`DspCore`, `SynthCore`, `DspEffects`, `Scope`, `BankManager`, `ISoundEngine`).
- **Interfaz gráfica 100% `WebView2`** (`juce::WebBrowserComponent` con backend `webview2` + `ABDShared::WebView2Bridge` + recursos servidos desde memoria) integrada en el workspace `pnpm` de la suite (`@abdsynths/shared`).
- **Mueble Eurorack de `N` filas `3U` homogéneas (adiós al `1U`):** Todas las filas tienen altura estándar `3U` (`ancho = HP × 15 px`) y crecen dinámicamente conforme se añaden módulos. Los módulos pequeños son simplemente estrechos (`4 HP`, `6 HP`), eliminando la doble geometría `1U/3U` que lastró a Omega.
- **Cableado fiel a hardware + Polifonía estilo VCV:**
  - **1 cable máximo por entrada** y *fan-out* libre en salidas (para sumar señales se usa un módulo `mixer`, igual que en Eurorack y Axoloti).
  - **Buses polifónicos (`1..16` canales por cable):** Fase 1 arranca con 1 voz activa, pero tanto los cables como el ABI de los módulos nacen preparados para transportar múltiples voces sin redibujar el patch.
- **Un único `PanelRenderer` con dos niveles estéticos + Auditoría Monaco:**
  1. **Auto-Faceplate (Fase 1):** Cualquier módulo nuevo se maqueta al instante en `3U` con skins conmutables **Moog**, **Doepfer A-100** e **Industrial ABD** a partir de su `.module.json`.
  2. **Modo Edición de Carátula / Manifiesto en JSON nativo (Fase 2):** Edición visual sobre el **mismo DOM en vivo** mientras suena el motor C++, modificando el editor para que lea y emita directamente JSON canónico (`.module.json`) sin pasar por YAML.
  3. **Monaco Editor oculto (*Audit Drawer*, lazy-load):** Cajón plegable bajo demanda para auditar `.module.json`, el patch `.abdmod` y la salida generada `.axp` / `.pd`.
- **Guardado dual propio (`.abdmod` + `.abdmodbank`) y exportación a ficheros (`.axp` / `.pd`):** Extensiones propias **`.abdmod`** (patch) y **`.abdmodbank`** (banco modular, separado deliberadamente de `.abdbank` de `ABDNeuModMakr` / `ABDAudioLab`), más exportación pura a ficheros `.axp` (Ksoloti/Axoloti) y `.pd` (Pure Data) puenteando automáticamente módulos visuales (`vu_scope`).

---

## Reglas de la casa

1. **Ningún árbol histórico o externo se modifica.** `ABDOmegaUnified`, `_RESOURCES/axoloti/axoloti-master` y `_RESOURCES/ksoloti/ksoloti-1.1.0` son de solo lectura.
2. **Independencia total respecto a `ABDOmegaUnified`.** Cero junctions de NTFS ni imports hacia `ABDOmegaUnified`: las ~8.000 líneas rescatadas entran limpias en `WebUI/`. La única dependencia hermana permitida es **`ABDShared`**, por las vías canónicas de la suite (`CMake` y `pnpm workspace:*`).
3. **Una sola fuente de verdad por módulo (`specs/modules/<id>.module.json`).** Prohibido declarar parámetros o puertos en dos sitios.
4. **C++ manda, `WebView2` dibuja.** Un solo motor de audio, un solo estado del patch (en C++) y un solo renderer de paneles `3U`.

---

## Documentación del proyecto

### Documentos canónicos de la suite ABD
| Fichero | Propósito |
|---|---|
| [`README.md`](README.md) | Resumen ejecutivo, reglas de arquitectura y tabla de decisiones |
| [`ROADMAP.md`](ROADMAP.md) | Fases de desarrollo con *Definition of Done* verificable |
| [`CHANGELOG.md`](CHANGELOG.md) | Historial de versiones y cambios relevantes |
| [`HANDOFF.md`](HANDOFF.md) | Contexto operativo, decisiones cerradas y siguientes pasos exactos |

### Memoria técnica y de diseño (`docs/`)
| Documento | Contenido |
|---|---|
| [`docs/01-hardware-y-ksoloti.md`](docs/01-hardware-y-ksoloti.md) | Especificaciones medidas de tu Axoloti Core rev1.2 (8 MB SDRAM) y validación de Ksoloti 1.1.0 |
| [`docs/02-formato-axoloti.md`](docs/02-formato-axoloti.md) | Anatomía real de `.axp` y `.axo` medida sobre el código de Ksoloti y 3.168 objetos |
| [`docs/03-postmortem-abdomegauified.md`](docs/03-postmortem-abdomegauified.md) | Autopsia de `ABDOmegaUnified`: por qué fallaron los múltiples motores y qué se rescata |
| [`docs/04-opciones-editor-web.md`](docs/04-opciones-editor-web.md) | Por qué no reescribimos `Ksoloti.exe` y usamos exportación de grafo a fichero |
| [`docs/05-vision.md`](docs/05-vision.md) | **Visión aprobada**: `ABDAXModular` en JUCE 9 + `WebView2` + `ABDShared`, filas `3U`, polifonía VCV y exportación |
| [`docs/06-plan-fase-1.md`](docs/06-plan-fase-1.md) | **Plan de Fase 1**: estructura de carpetas, los 9 módulos fundadores (incluido `mixer`) y pasos |
| [`docs/07-stack-y-reutilizacion.md`](docs/07-stack-y-reutilizacion.md) | Stack C++20 + JUCE 9.0.3, `ISoundEngine`, ABI freestanding polifónico y modelo "C++ manda" |
| [`docs/08-auditoria-omega-ui.md`](docs/08-auditoria-omega-ui.md) | Auditoría línea por línea de `ABDOmegaUnified` y matriz exacta de rescate (~8.000 L + Monaco oculto) |
| [`docs/09-formatos-y-manifiestos.md`](docs/09-formatos-y-manifiestos.md) | **Formatos canónicos**: `.module.json` (evolución de `.acemm`), `.abdmod` y `.abdmodbank` |
| [`docs/10-skins-y-shell-skeuomorfico.md`](docs/10-skins-y-shell-skeuomorfico.md) | **Skins y Skeuomorfismo**: mueble vs. módulo (mixto/uniforme), rescate de `ABDOmega` y encaje con `UnitKit` / `ABDShared` |
| [`docs/11-estandares-abdshared-y-modularidad-dsp.md`](docs/11-estandares-abdshared-y-modularidad-dsp.md) | **Estándares VST3 / `ABDShared`**: RCU lock-free, benchmark `0 allocs`, `DspSources.cmake` y qué DSP va a `ABDShared` vs. local |
| [`docs/12-motor-grafo-y-audio.md`](docs/12-motor-grafo-y-audio.md) | **Motor de grafo C++20**: estándar eléctrico, sub-bloques de 16 muestras, buses `1..16` ch, feedback, RCU e `ISoundEngine` |
| [`docs/13-protocolo-bridge-webview2.md`](docs/13-protocolo-bridge-webview2.md) | **Protocolo Bridge `WebView2`**: *intents*, `stateSnapshot`, `paramEcho`, telemetría `ScopeTap` y cajón Monaco con aislamiento QWERTY |
| [`docs/14-catalogo-modulos-y-build-juce9.md`](docs/14-catalogo-modulos-y-build-juce9.md) | **Catálogo DSP y Build JUCE 9**: mapeo a `ABDShared/Code`, catálogo Fases 2–3/Neutron, `DspSources.cmake` y Vite embebido |
| [`docs/15-shell-performance-y-wasm.md`](docs/15-shell-performance-y-wasm.md) | **Shell, Interpretación y Dual Nativo/WASM**: `SynthNavBar`, `@abdsynths/midi-keyb`, Pads/Seq/PerformanceDeck (`ABDMCx0x`), `audio_in`/`clock_sync` y `AudioWorklet` WASM |
| [`docs/16-estandares-vst3-wasm-y-edicion-rack.md`](docs/16-estandares-vst3-wasm-y-edicion-rack.md) | **Estándares VST3, ABI WASM y Auditoría Suite**: 16 Macros `APVTS`, ABI C plana (`MessagePort`), `HistoryManager`, `PatchbayMatrix`, i18n 2 capas y resiliencia `ABDMCx0x` |
| [`docs/17-diseno-motor-dsp-y-cmake-fase1.md`](docs/17-diseno-motor-dsp-y-cmake-fase1.md) | **Diseño Motor DSP Fase 1.1 + 1.2**: `PortBus` 16 ch, grafo RCU, mapeo exacto a `ABDShared/Code/`, `DspSources.cmake`, targets JUCE 9 / WASM / Benchmarks |

---

## Decisiones arquitectónicas cerradas

| # | Decisión | Motivo |
|---|---|---|
| D1 | Identidad y repo propio: **`ABDAXModular`** (`ajabadia/ABDAXModular`) | Sigue el patrón de repos independientes de cada sintetizador en `ABDSynths` |
| D2 | **JUCE 9.0.3** (`D:/desarrollos/juce`) + C++20 + **`ABDShared/Code`** | Un único motor nativo (**VST3 + Standalone**) + `ISoundEngine` apoyado en el DSP probado de la suite |
| D3 | **Interfaz gráfica 100% `WebView2`** | `juce::WebBrowserComponent` (`Backend::webview2`) + `ABDShared::WebView2Bridge` + recursos desde memoria |
| D4 | **Mueble Eurorack de `N` filas `3U` homogéneas dinámicas (sin `1U`)** | Elimina la complejidad y fallos de geometría `1U` vs `3U` (`RackRouter`/`forceUpper`) de Omega |
| D5 | **Cables polifónicos estilo VCV (`1..16` canales)** | Fase 1 opera a 1 voz, pero el ABI y los buses ya soportan polifonía sin redibujar el patch |
| D6 | **1 cable por entrada** (*fan-out* libre en salidas) + módulo `mixer` | Comportamiento idéntico a Eurorack real y mapeo 1:1 limpio a redes `<net>` de `.axp` |
| D7 | **Caja hardware única fija + carátulas por módulo (`moog`, `doepfer`, `industrial`)** | Mueble único fijo (roble + guías 3-slice + `power_bus`); cada módulo conserva su faceplate nativo y la administración global va a Fase 2 (`docs/10`, `docs/15`) |
| D8 | **Incubar `rack-kit/` bajo normas `UnitKit` (`<200 L`, `0 hex`, `0 __JUCE__`)** | Usa hoy `SynthNavBar`, `WebFrame v2` y `drag-core` de `ABDShared`, y permite promover `UnitRackShell` a `ABDShared` en Fase 2/3 sin romper nada hoy |
| D9 | **Monaco Editor conservado en modo oculto (*Audit Drawer*, lazy-load)** | Auditoría en vivo con JSON Schema de `.module.json`, `.abdmod` y salidas `.axp`/`.pd` |
| D10 | Formatos propios **`.abdmod`** y **`.abdmodbank`** + exportación a `.axp` / `.pd` | Evita pisar `.abdbank` (`ABDNeuModMakr` / `ABDAudioLab` / SysEx fijos) y mantiene exportación limpia a fichero |
| D11 | **Separación Primitivo DSP (`ABDShared`) vs. Adaptador Eurorack (`ABDAXModular`)** | Los algoritmos musicales nuevos son clases puras promovibles a `ABDShared/Code`; la fontanería de jacks/HP/Axoloti se queda aquí (`docs/11`) |
| D12 | **Cumplimiento íntegro de `CALIDAD_Y_ESTANDARES_VST3.md` desde Día 1** | Grafo RCU sin liberación en audio, FIFOs `trivially_copyable`, benchmark `0 allocs` (`operator new`), `DspSources.cmake`, `AutoUpdater` y 440 Hz |
| D13 | **Superficies externas de interpretación + compilación dual Nativo/WASM** | Teclado `@abdsynths/midi-keyb`, Pads, Arp, Chords, PianoRoll y `PerformanceDeck` fuera del rack sobre bus MIDI; mismo motor `JUCE-free` para VST3 y WASM + WebMIDI (`docs/15`) |
| D14 | **Automatización VST3 por 16 Macros fijas + i18n 2 capas + resiliencia `ABDMCx0x`** | Evita parámetros VST3 dinámicos prohibidos por el estándar; aplica `I18N_MULTI_LANGUAGE_STANDARD`, `WebFrame v2`, DC-blocker 5 Hz y tests de invarianza SR/buffer (`docs/16`) |

---

## Baseline inmutable de árboles externos (medido 2026-12-02)

| Árbol | Tamaño | Ficheros | Estado |
|---|---:|---:|---|
| `ABDOmegaUnified` | 5.090 MB | 60.955 | `main` @ `1b95141` (2026-10-15), **22 cambios sin commitear** (intactos) |
| `_RESOURCES\axoloti\axoloti-master` | 21 MB | 1.284 | Snapshot 2020 de solo lectura |
| `_RESOURCES\ksoloti\ksoloti-1.1.0` | 500 MB | 3.327 | Paquete oficial 1.1.0 intacto |
| `C:\Users\ajaba\ksoloti\1.1.0` | 68 MB | 4.158 | 3.168 `.axo` + 990 `.axp` descargados |
| `D:\desarrollos\juce` | — | — | **JUCE 9.0.3** verificado en `CMakeLists.txt` |
