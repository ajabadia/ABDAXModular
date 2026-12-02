# 06 · Plan de Fase 1 — El Rack Base de `ABDAXModular`

Sale directamente de `docs/05-vision.md`, `docs/07-stack-y-reutilizacion.md`, `docs/08-auditoria-omega-ui.md`, `docs/09-formatos-y-manifiestos.md`, `docs/10-skins-y-shell-skeuomorfico.md` y `docs/11-estandares-abdshared-y-modularidad-dsp.md`.

**Objetivo de la Fase 1:** Levantar `ABDAXModular` (Standalone + VST3 sobre **JUCE 9.0.3**, interfaz gráfica **`WebView2`** y **`ABDShared`**), con grafo modular C++20 preparado para cables polifónicos (`1..16` canales, operando a 1 voz en Fase 1), mueble Eurorack de **`N` filas `3U` dinámicas**, **Auto-Faceplate (skins Moog y Doepfer)** desde manifiestos **`.module.json`**, motor rescatado de **latiguillos SVG** (1 cable por entrada), cajón oculto de **auditoría Monaco**, **9 módulos fundadores** (incluido `mixer`), guardado **`.abdmod`** y exportación a fichero `.axp` y `.pd`.

---

## 6.1 Criterio de terminado de Fase 1 (Definition of Done)

1. **Compilación limpia CMake + MSVC x64 + `DspSources.cmake`** contra `JUCE 9.0.3` (`D:/desarrollos/juce`) y `ABDShared/Code`, generando `ABDAXModular` Standalone (`.exe`), `VST3`, `ABDAXModular_Tests` y `ABDAXModular_Benchmarks` (verificación `0 allocs` interceptando `operator new`).
2. **Registro único de módulos (`specs/modules/*.module.json` → `.gen.h` + catálogo TS):** Cero parámetros, puertos ni índices mágicos duplicados entre C++ y `WebView2`.
3. **Grafo modular C++20 RT-safe con RCU lock-free (`docs/11`), buses polifónicos (`1..16` canales) y regla 1-cable-por-entrada:**
   - Intercambio atómico del `const CompiledPatchPlan*` con destrucción diferida en el hilo de mensaje (cero `delete` en `processBlock()`), FIFOs `std::is_trivially_copyable_v`, `ScopedNoDenormals` y `masterSoftClip`.
   - *Fan-out* libre desde salidas y máximo 1 cable por jack de entrada (reemplazo limpio al reconectar).
   - Fase 1 ejecuta con `voices = 1`, pero `PortBus` y el ABI de módulo ya operan sobre `channels`.
4. **Los 9 módulos fundadores funcionando con DSP de `ABDShared`:**
   - `midi_cv` (`6 HP` — Note/Vel/PitchBend/Mod → V/Oct, Gate, Trigger, Vel, Mod; preparado para selector `1..16` voces).
   - `vco` (`10 HP` — PolyBLEP: seno, triángulo, sierra, cuadrada/pulso con PWM y FM).
   - `vcf` (`10 HP` — Filtro resonante TPT / Moog Ladder de `ABDShared`).
   - `vca` (`6 HP` — Ganancia lineal/exponencial libre de clicks con entrada CV).
   - `adsr` (`8 HP` — Envolvente ADSR).
   - `lfo` (`8 HP` — LFO multimodo bipolar/unipolar).
   - `mixer` (`8 HP` — Mezclador de 4 entradas para sumar audio o CV, imprescindible con la regla de 1 cable por entrada).
   - `vu_scope` (`10 HP` — Vúmetro + osciloscopio alimentado por `ABDShared/Scope`, perfil `visual_thru` / `visual_tap`).
   - `audio_out` (`6 HP` — Salida maestra L/R con limitador suave de protección y nivel maestro).
5. **Mueble Eurorack `3U` skeuomórfico + skins por mueble/módulo + cables físicos (`docs/10`):**
   - Filas `3U` homogéneas dinámicas con laterales y raíles físicos (`cabinetSkin`), y cascada `moduleSkin` (`instance.skin` → `defaultSkin` → `"inherit"`) más interruptor global *"Mixto / Uniformar"*.
   - Rescate skeuomórfico de `ABDOmega` (tornillería M3, relieve físico, jacks hundidos con LED de señal, fuente `Microgramma`) construido en `WebUI/src/rack-kit/` cumpliendo las 4 reglas de `UnitKit` (`< 200` líneas por fichero, `0` `#hex`/`rgb` fuera de tokens, `0` `window.__JUCE__`, `0` emojis) y apoyado en `drag-core.js`, `SynthNavBar`, `WebFrame v2` y `bg_tile512.webp` de `ABDShared`.
   - `PatchCableManager` rescatado (catenaria SVG, colores, *ghosting*, tecla `[H]`, repulsión al cursor, *drag-to-patch*) + vista `ModMatrix v2` / `PatchbayMatrix`.
6. **Cajón oculto de Auditoría Monaco (*lazy-load*):**
   - Plegado por defecto (0 ms en arranque); al abrirlo muestra en Monaco con validación JSON Schema el patch vivo `.abdmod`, los `.module.json` cargados, diagnósticos del grafo y la previsualización en vivo del `.axp` y `.pd`.
7. **Tests deterministas C++:** Render offline de la cadena `midi_cv → vco → mixer → vcf → adsr → vca → audio_out` verificando RMS, ausencia de NaN/Inf y ausencia de clicks.
8. **Guardado `.abdmod` y exportación a fichero `.axp` / `.pd`:**
   - Guardar y cargar `.abdmod` completo desde C++.
   - Exportar a fichero `.axp` y `.pd` puenteando automáticamente `vu_scope`, comprobado abriendo el `.axp` resultante en `Ksoloti.exe`.

---

## 6.2 Estructura del repositorio (`ABDAXModular`)

```text
ABDAXModular/
├── CMakeLists.txt                  # JUCE 9.0.3 (D:/desarrollos/juce) + ../ABDShared/Code
├── package.json                    # Miembro del pnpm-workspace raíz (WebUI Vite + Vitest)
├── .gitattributes                  # LF global, CRLF en *.bat / *.cmd
├── .gitignore
├── README.md                       # 1/4 Docs obligatorias ABD
├── CHANGELOG.md                    # 2/4 Docs obligatorias ABD
├── HANDOFF.md                      # 3/4 Docs obligatorias ABD
├── ROADMAP.md                      # 4/4 Docs obligatorias ABD
├── specs/
│   ├── schema/module.schema.json   # Esquema formal de .module.json (evolución limpia de .acemm)
│   └── modules/                    # ÚNICA fuente de verdad de los 9 módulos (*.module.json)
├── scripts/
│   └── generate_registry.mjs       # Genera Source/Generated/*.gen.h y WebUI/src/generated/*
├── Source/
│   ├── Core/                       # Grafo polifónico 1..16ch, orden topológico, .abdmod JSON
│   ├── Modules/                    # Cores C++20 freestanding apoyados en ABDShared/Code
│   ├── Export/                     # Exportadores a fichero: AxpExporter (.axp) y PdExporter (.pd)
│   ├── Bridge/                     # Intents/Snapshots sobre ABDShared::WebView2Bridge + Scope
│   ├── Plugin/                     # AudioProcessor + Editor WebView2 (JUCE 9) + ISoundEngine
│   └── Tests/                      # Suite C++ unitaria y render headless determinista
├── WebUI/                          # Interfaz gráfica 100% WebView2 (TS/ES Modules + Vite)
│   ├── index.html
│   ├── vite.config.ts
│   └── src/
│       ├── core-ui/                # Primitivas puras rescatadas de omega-ui-core (~5.5k L)
│       ├── auto-faceplate/         # Maquetador automático 3U HP + skins Moog / Doepfer / ABD
│       ├── cables/                 # PatchCableManager rescatado (~1.9k L, 1 cable/entrada)
│       ├── patchbay/               # Vista opcional de matriz rescatada
│       ├── audit-drawer/           # Monaco Editor oculto (lazy-load) para auditoría
│       ├── rack/                   # Mueble de N filas 3U dinámicas, SynthNavBar, semáforo Axoloti
│       └── faceplate-editor/       # (Fase 2) Modo edición in-situ sobre el mismo DOM
└── docs/                           # Memoria arquitectónica y referencias verificadas (01..08)
```

---

## 6.3 Secuencia de pasos de la Fase 1

| Paso | Bloque | Entregable verificable |
|---|---|---|
| **1. Cimientos y Registro Único** | `specs/` + `scripts/generate_registry.mjs` + `CMakeLists.txt` (JUCE 9.0.3 + `ABDShared`) | Generación automática `.gen.h`/TS de los 9 módulos y primera compilación limpia de `ABDAXModular` (Standalone, VST3 y Tests) |
| **2. Motor de Grafo Modular C++ (1..16 ch)** | `Source/Core/` + `Source/Modules/` + `Source/Tests/` | Grafo lock-free (1 cable/entrada, *fan-out* libre, bus polifónico a 1 voz inicial) + los 9 módulos pasando test de audio offline |
| **3. Ventana JUCE 9 + `WebView2`** | `Source/Plugin/` + `Source/Bridge/` + `WebUI/` base | Standalone/VST3 abriendo `WebView2` con `SynthNavBar`, `MidiKeyboard` y comunicación C++ ↔ UI |
| **4. Rescate Visual + Mueble `3U` Moog/Doepfer** | `WebUI/src/core-ui/` + `auto-faceplate/` + `rack/` | Filas `3U` dinámicas pintando los 9 módulos con cambio instantáneo entre skins **Moog**, **Doepfer** e **Industrial ABD** |
| **5. Latiguillos SVG + Telemetría `vu_scope`** | `WebUI/src/cables/` + `patchbay/` + `SpscRingBuffer` | Cableado interactivo en tiempo real sin clicks y osciloscopio/vúmetro fluido |
| **6. Cajón Monaco + `.abdmod` + Export `.axp`/`.pd`** | `audit-drawer/` + `Serializer` + `AxpExporter` / `PdExporter` | Guardado `.abdmod`, inspección en vivo en Monaco y exportación a fichero `.axp` validada en `Ksoloti.exe` |
