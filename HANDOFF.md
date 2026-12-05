# Handoff Document — ABDAXModular

> **Última actualización:** 2026-12-05
> **Repositorio:** `https://github.com/ajabadia/ABDAXModular.git` (rama `main`)
> **Fase actual:** **Fases 1, 2 y 4 completadas**; **Fase 3 en expansión** (`153` módulos / `535` parámetros verificados hasta **Oleada 24**; `89 portable`, `62 desktop_only`, `2 visual_thru`).

---

## Qué está implementado y verificado

- [x] **Motor C++20 Dual (Nativo + WASM — `Source/DSP/`, `Source/Plugin/`, `Wasm/`):**
  - Núcleo `JUCE-free` (`PortBus` `1..16` ch, `CompiledGraph`, `GraphEngine` con swap RCU lock-free, `ModularSession`, `Routing.h`, `Polyphony.h` `1..16` voces, `AbdmWasmBridge` C ABI).
  - **153 módulos** (Oleadas 1–24) compilando en MSVC `/W4 /WX` (`50/50` tests C++ en `ABDAXModular_Tests`, sondas `ZERO_ALLOC` sin asignaciones en `process()`), **WASM** (`Wasm/build_wasm.bat`) y **Standalone + VST3**.
  - **Ruteo multipuerto, `midi_out` real y paquetes dinámicos:** buses Main + Aux, cola SPSC CC, drain MIDI Out en WASM y JUCE, y handler nativo `loadWorkingDirModules` conectado en `BridgeNative.mjs` + `PluginEditor.cpp`.
- [x] **Shell `ABDShared`, Pipeline de Drop, Nord Modular `.pch`, i18n y Carátulas `"ui"` (`WebUI/`):**
  - Pipeline único `fileDropPipeline.mjs` (`.abdmod`, `.abdmodbank`, `.axp`, `.axs`, `.pd`, `.pch`) + `Alt+drop` append + `HistoryManager` (`Deshacer`) + `noticeService.mjs` + `loadErrorsPanel.mjs` en el Audit Drawer.
  - **Importador Nord Modular G1 (`.pch`):** `pchImporter.mjs` + `pchCables.mjs` + `pchTables.mjs` (`88` `typeId` verificados contra `modules.xml`), `100 %` de módulos mapeados en las 8 muestras de `docs/temp/nm_samples/`, modal `Archivo -> Importar Nord Modular (.pch)...`, y auditoría sobre `50.681` `.pch` (`scripts/nm_archive_audit.mjs` + `docs/nord-modular-top-faltantes.md` + `docs/nord-modular-library-uso.md`).
  - **Internacionalización `ES` / `EN` y calidad:** `modules{Es,En}.mjs`, `notices{Es,En}.mjs`, `menus{Es,En}.mjs`, `labels{Es,En}.mjs` (`129` claves), títulos y etiquetas del rack repintados al vuelo en `onLocaleChange`, `verify_preview_files.mjs --check`, `generated_sync.test.mjs` (`pretest`) y E2E Playwright (`rack_drop`, `app_flows`, `import_flows` sobre `session.mjs`).
  - **Miniaturas `.webp`:** **153 / 153** cubiertas en `ABDShared/Assets/modules/`.
- [x] **Auditorías y Selección de Futuro Catálogo (`docs/`):**
  - **Contrib / Pure Data:** `scripts/scan_contrib_and_pd.mjs` + `scripts/curated_candidates.mjs` -> `docs/contrib-y-puredata-candidatos.md` (`39` curados, `16` en `FIRST_PORTS`).
  - **Roland AIRA Modular:** `scripts/audit_aira_contracts.mjs` -> `docs/roland-aira-cobertura.md` (`31/31` submódulos y `4` unidades cruzadas; `TORCIDO` pendiente de medición con `abdaudiolab`, `SCOOPER` pendiente de DSP).
- [x] **Editor Externo `ABDOmegaEditor` (`D:\desarrollos\ABDSynths\ABDOmegaUnified\web`):**
  - Paneles desacoplables (`FloatingDockWindow`, `Contrato C++`, árbol de capas), `Plate y Módulo 3U`, `StructuralAuditor`, capa `next-intl` (`shared.json` + `editor.json`, `buildHelpData` en `helpData.ts`).

---

## Siguientes pasos pendientes

1. **Oleada 25 (`bd3_808`, `dr0_perc`, `cy3_cymbal`, `multi_chorus`, `phaser_32`, `reverb_classic`):** en progreso / pendiente de integración final y miniaturas `.webp`.
2. **Nord Modular G1:** cerrar pérdidas de cables por pines/tablas detectadas por el dry-run y, en futuras oleadas, añadir los bloques faltantes del Top 5 (`#76 OnOff`, `#115 NoteVelScal`, `#45 VocalFilter`, `#99 PatternGen`).
3. **Roland AIRA Modular (`ROADMAP.md`):** medir `TORCIDO` y `FORMANT FILTER` con `abdaudiolab` sobre el hardware real y portar `SCOOPER`.
