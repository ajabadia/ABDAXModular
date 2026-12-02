# Handoff Document — ABDAXModular

> **Última actualización:** 2026-12-02
> **Repositorio:** `https://github.com/ajabadia/ABDAXModular.git` (rama `main`)
> **Fase actual:** Fase 0 COMPLETADA (modo diseño y documentación, sin programar aún)

---

## Qué se ha cerrado en Fase 0

- [x] Nombre definitivo del producto, targets CMake y repositorio: **`ABDAXModular`** (`ajabadia/ABDAXModular`).
- [x] Inicializado repositorio Git local (`main`), remoto `origin`, `.gitattributes` y `.gitignore`.
- [x] Arquitectura unificada aprobada: **JUCE 9.0.3** (`D:/desarrollos/juce`) + C++20 + **`ABDShared/Code`** + UI **100% `WebView2`**.
- [x] Especificación de formatos cerrada (`docs/09-formatos-y-manifiestos.md`):
  - **`.module.json`**: evolución limpia en JSON de `omega-schema-v7` / `.acemm` (`metadata` + `params` + `ports` + `telemetry` + `export` + bloque `ui` opcional compatible con los renderers rescatados). **En Fase 2 se modificará el editor para que genere directamente `.module.json`**, sin conversores YAML → JSON.
  - **`.abdmod`**: patch modular individual en JSON.
  - **`.abdmodbank`**: banco de patches modulares (separado expresamente de `.abdbank` de `ABDNeuModMakr` / `ABDAudioLab` y de los bancos SysEx fijos de `ABDBankManager`).
- [x] Reglas de rack y motor cerradas (`docs/05` y `docs/06`):
  - **Polifonía:** Cables polifónicos estilo VCV (`1..16` canales en el bus y ABI desde el día 1; Fase 1 arranca operando a 1 voz).
  - **Mueble:** **`N` filas Eurorack `3U` homogéneas** que crecen dinámicamente al añadir módulos (eliminada la fila `1U`).
  - **Cableado:** **1 cable máximo por entrada**, *fan-out* libre en salidas + módulo `mixer` de 4 entradas en el set fundador.
  - **Alcance Axoloti / Pure Data:** **Solo exportación de ficheros** (`.axp` y `.pd`) con bypass automático de módulos visuales (`vu_scope`).
  - **Auditoría integrada:** **Monaco Editor oculto (*lazy-load*)** con validación JSON Schema bajo demanda.
- [x] Arquitectura de Skins y relación con `ABDShared` (`docs/10-skins-y-shell-skeuomorfico.md`):
  - Separación `cabinetSkin` (mueble) + `moduleSkin` (herencia por defecto, mezcla Eurorack por módulo y botón global *"Uniformar al mueble"*).
  - Rescate skeuomórfico del antiguo `ABDOmega` (tornillos M3, relieve físico, jacks con LED, fuente `Microgramma`) combinado con los componentes vivos de `ABDShared` (`SynthNavBar`, `WebFrame v2`, `drag-core.js`, `bg_tile512.webp`).
  - Incubación en `WebUI/src/rack-kit/` cumpliendo desde el día 1 las 4 compuertas de `UnitKit` (`< 200` L/fichero, `0` colores literales fuera de tokens, `0` `window.__JUCE__`, `0` emojis) para poder promoverlo limpiamente como `UnitRackShell` a `ABDShared` en Fase 3 sin tocar repos hermanos durante el arranque.
- [x] Cumplimiento de `CALIDAD_Y_ESTANDARES_VST3.md` y política de módulos DSP (`docs/11-estandares-abdshared-y-modularidad-dsp.md`):
  - Separación entre **Primitivo DSP puro** (vive o se promueve a `ABDShared/Code/{DspCore,SynthCore,DspEffects}` cuando tiene valor musical reutilizable en otros sintes) y **Adaptador Eurorack** (`PortBus` + `.module.json` + fontanería de cables, que vive siempre en `ABDAXModular`).
  - Compuertas VST3 obligatorias desde Fase 1: `DspSources.cmake`, swap RCU del grafo sin liberación en hilo de audio, FIFOs `trivially_copyable`, benchmark `0 allocs` (`operator new`), `AutoUpdater`, `HardwareMidiPicker` e inyector de diagnóstico 440 Hz.
- [x] Especificación interna del motor de grafo C++20 (`docs/12-motor-grafo-y-audio.md`): estándar eléctrico normalizado, sub-bloques de 16 muestras (`0.33 ms`), buses polifónicos `1..16` ch, rutas `normalled`, ruptura de ciclos de feedback, RCU por generaciones y envoltorio `ISoundEngine`.
- [x] Especificación del protocolo Bridge C++ ↔ `WebView2` (`docs/13-protocolo-bridge-webview2.md`): *intents*, `stateSnapshot`, `paramEcho`, telemetría `ScopeTap` + `AudioThreadSnapshot` y cajón oculto Monaco con aislamiento QWERTY (`WebFrame v2` + `OverlayFocus`).
- [x] Catálogo DSP y arquitectura de build JUCE 9.0.3 (`docs/14-catalogo-modulos-y-build-juce9.md`): mapeo 1-a-1 de los 9 fundadores + 16 módulos avanzados sobre cabeceras reales de `ABDShared/Code/`, `DspSources.cmake` (`/MT`, `/MP OFF`, `WebView2` estático) y compuerta *Ready-to-Code*.

---

## Siguiente paso cuando se decida abrir la fase de código (Fase 1 · Paso 1.1)

### Qué se puede delegar a un LLM ligero / local (bajo riesgo, 100% determinista)
- **Bloque A (Recomendado primero — Cero dependencias npm/C++):** Esquema `specs/schema/module.schema.json`, los 9 manifiestos `specs/modules/*.module.json` (verificando nombres reales de objetos en `C:/Users/ajaba/ksoloti/1.1.0/axoloti-factory/objects`), validador y generador en Node puro (`scripts/generate_registry.mjs` → `Source/Generated/ModuleSpecs.gen.h` + `WebUI/src/generated/moduleCatalog.gen.ts`) y suite `node --test`.
- **Bloque B (Puro string/XML, sin JUCE):** Funciones puras de exportación `AxpExporter` / `PdExporter` en prototipo o tests de formato contra `docs/02-formato-axoloti.md` y `docs/09-formatos-y-manifiestos.md`.
- **Bloque C (Extracción mecánica UI):** Adaptación de hojas de tokens CSS de skins (`moog.css`, `doepfer.css`, `industrial.css`) respetando `0` literales fuera de tokens y `< 200` líneas por fichero (`docs/10`).

### Qué reservar para el modelo principal (alto acoplamiento / tiempo real)
1. `CMakeLists.txt` (`ABDAXModular`) contra **JUCE 9.0.3** (`D:/desarrollos/juce`) + `../ABDShared/Code` + `WebView2`.
2. Motor C++20 en tiempo real: grafo modular lock-free (`1..16` canales polifónicos), cores DSP sobre `ABDShared` e `ISoundEngine`.
3. Puente bidireccional C++ ↔ `WebView2` (`ABDShared::WebView2Bridge` + `SpscRingBuffer` de `Scope`) e integración de `PatchCableManager`.
