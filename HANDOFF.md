# Handoff Document — ABDAXModular

> **Última actualización:** 2026-12-08
> **Repositorio:** `https://github.com/ajabadia/ABDAXModular.git` (rama `main`)
> **Fase actual:** **Fases 1, 2 y 4 completadas**; **Fase 3 en expansión** (`190` módulos verificados en `specs/modules/`, `ctest` `2/2`, `npm test` `585/585`, WASM y JUCE Standalone/VST3 compilando).

---

## Qué está implementado y verificado

- [x] **Motor C++20 Dual (Nativo + WASM — `Source/DSP/`, `Source/Plugin/`, `Wasm/`):**
  - Núcleo `JUCE-free` (`PortBus` `1..16` ch, `CompiledGraph`, `GraphEngine` con swap RCU lock-free, `ModularSession`, `Routing.h`, `Polyphony.h` `1..16` voces, `AbdmWasmBridge` C ABI).
  - **190 módulos** compilando en MSVC (Standalone + VST3), `ctest` headless (`2/2`, incluyendo `ABDAXModular_Core_Tests` `66/66` y `ZeroAlloc_Benchmark` con `allocs=0`) y **WASM** (`Wasm/build_wasm.bat`).
  - **Oleada 28 Mutable Instruments MIT-limpia:** `mi_plaits` vendorizado (`plaits::Voice`, 24 motores), `mi_warps`, `mi_marbles`, `mi_tides`, `mi_ripples` y `mi_grids` (patrones propios `constexpr` MIT en `Wave28GridsPatterns.{h,cpp}`, `0` restos GPLv3 en `Source/`).
  - **Oleada 29 `Wave33MutableModules`:** `mi_stages`, `mi_blades`, `mi_streams`; `desktop_only`, MIT, `float`-only, `0` allocs en `process()`, `201` módulos / `693` parámetros, `WAVE33_ZERO_ALLOC probe=ok modules=3 allocs=0`.
  - **Oleada 30 `Wave34MutableModules`:** `mi_elements`, `mi_frames`, `mi_edges`, `mi_peaks`; `desktop_only`, MIT sin GPL v3, `float`-only, `0` allocs en `process()`, `205` módulos / `721` parámetros, `WAVE34_ZERO_ALLOC probe=ok modules=4 allocs=0`.
  - **Ruteo multipuerto, `midi_out` real y paquetes dinámicos:** buses Main + Aux, cola SPSC CC, drain MIDI Out en WASM y JUCE, y handler nativo `loadWorkingDirModules` conectado en `BridgeNative.mjs` + `PluginEditor.cpp`.
- [x] **Shell `ABDShared`, Pipeline de Drop, Nord Modular `.pch`, i18n y Carátulas `"ui"` (`WebUI/`):**
  - Pipeline único `fileDropPipeline.mjs` (`.abdmod`, `.abdmodbank`, `.axp`, `.axs`, `.pd`, `.pch`) + `Alt+drop` append + `HistoryManager` (`Deshacer`) + `noticeService.mjs` + `loadErrorsPanel.mjs` en el Audit Drawer.
  - **Importador Nord Modular G1 (`.pch`):** `pchImporter.mjs` + `pchCables.mjs` + `pchTables.mjs` (`100 %` de los `28.931` `.pch` con módulos cubiertos tras mapear los `19` `typeId` pendientes; `28.879/28931` importan en dry-run con `6.78 %` pérdida de cables), modal `Archivo -> Importar Nord Modular (.pch)...`, y auditoría sobre `50.681` `.pch` (`scripts/nm_archive_audit.mjs` + `docs/nord-modular-top-faltantes.md` + `docs/nord-modular-library-uso.md`).
  - **Internacionalización `ES` / `EN` y calidad:** `modules{Es,En}.mjs`, `notices{Es,En}.mjs`, `menus{Es,En}.mjs`, `labels{Es,En}.mjs` (`129` claves), títulos y etiquetas del rack repintados al vuelo en `onLocaleChange`, `verify_preview_files.mjs --check`, `generated_sync.test.mjs` (`pretest`) y E2E Playwright (`rack_drop`, `app_flows`, `import_flows` sobre `session.mjs`).
  - **Miniaturas `.webp`:** **153 / 153** cubiertas en `ABDShared/Assets/modules/`.
- [x] **Auditorías y Selección de Futuro Catálogo (`docs/`):**
  - **Contrib / Pure Data:** `scripts/scan_contrib_and_pd.mjs` + `scripts/curated_candidates.mjs` -> `docs/contrib-y-puredata-candidatos.md` (`39` curados, `16` en `FIRST_PORTS`).
  - **Roland AIRA Modular:** `scripts/audit_aira_contracts.mjs` -> `docs/roland-aira-cobertura.md` (`31/31` submódulos y `4` unidades cruzadas; `TORCIDO` pendiente de medición con `abdaudiolab`, `SCOOPER` pendiente de DSP).
- [x] **Editor Externo `ABDOmegaEditor` (`D:\desarrollos\ABDSynths\ABDOmegaUnified\web`):**
  - Paneles desacoplables (`FloatingDockWindow`, `Contrato C++`, árbol de capas), `Plate y Módulo 3U`, `StructuralAuditor`, capa `next-intl` (`shared.json` + `editor.json`, `buildHelpData` en `helpData.ts`).

---

## Siguientes pasos pendientes

1. **Smoke test de audio real:** probar `ABDAXModular.exe` / `start.bat` con `mi_plaits` (24 motores), `mi_grids`, `mi_warps`, `brds_feedbackfm` y los módulos recientes (`cv_meter`, `tuner`, `user_sampler`, `poly_*`).
2. **Nord Modular G1:** reducir las pérdidas de cables por pines sin mapear (`81.374` entre mapeados, p. ej. `#85 OscSlvFM`) y ampliar el mapeo de `[ParameterDump]`.
3. **Roland AIRA Modular (`ROADMAP.md`):** medir `TORCIDO` y `FORMANT FILTER` con `abdaudiolab` sobre el hardware real y portar `SCOOPER`.
