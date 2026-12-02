# Roadmap — ABDAXModular

Hoja de ruta por fases de **`ABDAXModular`** (`https://github.com/ajabadia/ABDAXModular.git`) con criterios de aceptación verificables (*Definition of Done*).

---

## Fase 0: Investigación, Auditoría y Especificación de Formatos (COMPLETADA)

- [x] Verificación de hardware Axoloti Core rev1.2 (8 MB SDRAM) y toolchain Ksoloti 1.1.0 (`docs/01`).
- [x] Medición del contrato de ficheros `.axp` y `.axo` sobre 3.168 objetos reales (`docs/02`).
- [x] Postmortem de `ABDOmegaUnified` (`docs/03`) y auditoría cuantitativa de 106.506 líneas aislando ~8.000 líneas limpias para rescate (`docs/08`).
- [x] Definición de stack C++20 + **JUCE 9.0.3** (`D:/desarrollos/juce`) + **`WebView2`** + `ABDShared` + `ISoundEngine` (`docs/07`).
- [x] Cierre de visión (`docs/05`) y de la especificación de formatos (`docs/09`):
  - **`.module.json`** como evolución limpia en JSON de `omega-schema-v7` / `.acemm` (`ui` opcional, `telemetry` y `export`).
  - **`.abdmod`** (patch modular individual) y **`.abdmodbank`** (banco modular propio, sin colisionar con `.abdbank` de `ABDNeuModMakr` / `ABDAudioLab` ni con bancos SysEx fijos).
  - Polifonía por cables estilo VCV (`1..16` canales; 1 voz activa en Fase 1).
  - Mueble Eurorack de **`N` filas `3U` homogéneas dinámicas** (eliminada la fila `1U`).
  - **1 cable máximo por entrada**, *fan-out* libre en salidas + módulo `mixer`.
  - **Solo exportación a fichero** (`.axp` / `.pd`), sin priorizar conexión directa al hardware.
  - Repositorio Git independiente inicializado (`ajabadia/ABDAXModular`).

---

## Fase 1: Rack Base `3U`, Auto-Faceplate (Moog/Doepfer), Cables y Exportación a Fichero (PENDIENTE)

**Definition of Done:** Ejecutable Standalone y plugin VST3 `ABDAXModular` en JUCE 9.0.3 con UI 100% `WebView2`, mueble de filas `3U` dinámicas donde se instancian y cablean los 9 módulos fundadores (`midi_cv`, `vco`, `vcf`, `vca`, `adsr`, `lfo`, `mixer`, `vu_scope`, `audio_out`) definidos en `.module.json`, skins Moog/Doepfer conmutables, cajón oculto Monaco operativo, guardado `.abdmod` y exportación a fichero `.axp` y `.pd`.

- [ ] **1.1 Infraestructura, `DspSources.cmake` y Registro Único (`.module.json`):**
  - [ ] `CMakeLists.txt` (`ABDAXModular`) + `DspSources.cmake` enlazando `JUCE 9.0.3` (`D:/desarrollos/juce`) + `../ABDShared/Code` (`DspCore`, `SynthCore`, `DspEffects`, `Scope`, `AutoUpdater`, `HardwareMidiDetect`, `WebView2Bridge`) con `JUCE_USE_WIN_WEBVIEW2=1`.
  - [ ] `specs/schema/module.schema.json`, los 9 manifiestos `*.module.json` fundadores y `scripts/generate_registry.mjs`.
  - [ ] Alta en el workspace `pnpm` consumiendo `@abdsynths/shared`.
- [ ] **1.2 Motor de Grafo Modular C++20 (RCU Lock-Free, Buses `1..16` ch, `0 allocs`):**
  - [ ] Compilador topológico RCU con destrucción diferida fuera del hilo de audio, FIFOs `trivially_copyable`, `ScopedNoDenormals`, rampas anti-click, `masterSoftClip` y envoltorio `ISoundEngine`.
  - [ ] Implementación de los 9 adaptadores de módulos fundadores sobre primitivos de `ABDShared`: `midi_cv`, `vco`, `vcf`, `vca`, `adsr`, `lfo`, `mixer`, `vu_scope`, `audio_out`.
  - [ ] Suites `ABDAXModular_Tests` (render determinista, bloques variables `0..4096`, `44.1..192 kHz`) y `ABDAXModular_Benchmarks` (`0 allocs` con reemplazo de `operator new`).
- [ ] **1.3 Puente JUCE 9 + `WebView2` + Servicios Estándar `ABDShared`:**
  - [ ] Contenedor `WebView2` (`ABDShared::WebView2Bridge`), `SynthNavBar` (canal MIDI `1..16`, `HardwareMidiPicker`, polaridad `Dark/Light`, inyector **Diagnóstico 440 Hz**, `AboutDialog` + `AutoUpdater`), `WebFrame v2` (`OverlayFocus`), `MidiKeyboard` y `FitStage`.
- [ ] **1.4 Rescate Skeuomórfico + Mueble `3U` Dinámico (`rack-kit/` compatible con `UnitKit`):**
  - [ ] Extracción limpia de primitivas skeuomórficas de `ABDOmega` / `omega-ui-core` (tornillos M3, sombras físicas, jacks con LED, fuente `Microgramma`) bajo las 4 reglas de `ABDShared/UnitKit` (`< 200` L/fichero, `0` colores literales fuera de tokens, `0` `window.__JUCE__`, `0` emojis) y apoyadas en `drag-core.js` y `bg_tile512.webp`.
  - [ ] Jerarquía de skins `cabinetSkin` + `moduleSkin` (mezcla Eurorack por módulo + modo *"Uniformar al mueble"*) con temas **`moog`**, **`doepfer`** e **`industrial`**.
  - [ ] Integración de `PatchCableManager` (aplicando regla de 1 cable por entrada) y `ModMatrix v2` / `PatchbayMatrix`.
- [ ] **1.5 Cajón Oculto de Auditoría (Monaco Lazy-Load):**
  - [ ] Panel plegable bajo demanda con Monaco Editor y validación JSON Schema en vivo para inspeccionar `.abdmod`, `.module.json`, diagnósticos y previsualización `.axp` / `.pd`.
- [ ] **1.6 Guardado `.abdmod` y Exportadores a Fichero (`.axp` / `.pd`):**
  - [ ] Serialización `.abdmod` en C++ y semáforo de portabilidad hardware en la barra del rack.
  - [ ] `AxpExporter` y `PdExporter` con bypass automático de `vu_scope`, validado abriendo el `.axp` en `Ksoloti.exe`.

---

## Fase 2: Editor de Carátulas/Manifiestos en JSON Nativo, Bancos `.abdmodbank` y Polifonía Activa (PLANIFICADO)

- [ ] **Adaptar/modificar el editor de carátulas y manifiestos para que lea, valide y genere directamente JSON canónico (`.module.json`)** contra `module.schema.json` (sin YAML ni conversores intermedios), integrado sobre el mismo DOM `3U` en `WebView2`.
- [ ] Gestor de bancos modulares con formato propio **`.abdmodbank`** (categorías, búsqueda, favoritos, tags, SHA-256 e indicador de compatibilidad Axoloti, sin colisionar con `.abdbank`).
- [ ] Activación del selector de voces (`1..16` canales) en `midi_cv` y visualización de cables polifónicos.
- [ ] MIDI Learn y soporte de controladores hardware externos de la suite.

---

## Fase 3: Catálogo Ampliado ABD, Promoción a `ABDShared` (Semimodulares) y Objetos `.axo` Propios (PLANIFICADO)

- [ ] **Promoción a `ABDShared` para habilitar Semimodulares futuros (ej. Neutron / MS-20 / 2600):**
  - [ ] Promover primitivos DSP nuevos a `ABDShared/Code/{DspCore,SynthCore,DspEffects}`.
  - [ ] Promover `PatchCableManager` + `PortSocket` (`ABDShared/Components/PatchCables/`) y el núcleo de ruteo con soporte de conexiones normalizadas (`normalled: true`) a `ABDShared/Code/`, más `UnitRackShell`.
- [ ] Nuevos módulos con firma ABD (Chorus BBD `JUNiO`, filtros `IR3109` / `80017A`, secuenciador por pasos, efectos `DspEffects`) y skins temáticas adicionales de la suite (`juno`, `ms2000`, `cz101`, `deepmind`).
- [ ] Objetos `.axo` propios en C para módulos ABD clave y validación con `pluginval`.
- [ ] *(Opcional, baja prioridad)* Explorar conexión/subida directa al hardware Axoloti si sobra tiempo.
