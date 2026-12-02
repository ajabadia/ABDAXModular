# 08 · Auditoría de `ABDOmegaUnified` (UI y Editor) y Decisión de Rescate

Auditoría estática realizada el **2 de diciembre de 2026** sobre `ABDOmegaUnified` (respetando sus 22 cambios sin commitear), complementando `docs/07-stack-y-reutilizacion.md`.

---

## 8.1 Radiografía cuantitativa por capas

Conteo real excluyendo ficheros autogenerados y separando código de producción de suites de test:

| Capa | Ruta en `ABDOmegaUnified` | Ficheros Prod | Líneas Prod | Ficheros Test | Líneas Test | Tecnología |
|---|---|---:|---:|---:|---:|---|
| `omega-ui-core` | `web/src/omega-ui-core` | 128 | **13.001** | 9 | 1.275 | ~5.500 L puras HTML/CSS/TS + ~7.500 L React/UCA/Distill |
| `manifest-editor` | `web/src/features/manifest-editor` | 376 | **49.947** | 76 | 20.903 | Next.js 16 + React 19 + Monaco + Framer Motion |
| `rack-player` | `web/src/features/rack-player` | 5 | **1.290** | 5 | 1.006 | React 19 + `AudioWorklet` WASM |
| `host/ui` | `host/ui/src` | 54 | **7.952** | 0 | 0 | Vanilla TS + SVG + `WebView2` |
| `host/src` | `host/src` | 124 | **8.528** | 16 | 2.604 | C++20 + JUCE 8.0.12 + runtime WASM |
| **Total** | | **687** | **80.718** | **106** | **25.788** | **106.506 líneas** |

---

## 8.2 Causa raíz del problema de sincronización

El proyecto no tenía un problema de diseño gráfico, sino de **multiplicidad de motores ejecutando la misma tarea**:

1. **Dos motores de audio distintos:**
   - Host C++ con `WasmHostInterface` frente a navegador con `wasmRuntime.ts` (`AudioWorklet` cargando `.wasm` `SIDE_MODULE` asíncronos).
2. **Tres motores de pintado e interacción para el mismo frontal de módulo:**
   - **Editor React (`CellNode.tsx`):** Posicionamiento con hooks React/Framer Motion y lógica propia de rotación de knobs (`handleKnobDragMove`).
   - **Host JUCE Vanilla TS (`ManifestRenderer.ts` + `ModuleRenderer.ts`):** Inyección de coordenadas por expresión regular sobre strings HTML y enlace de eventos DOM con `ControlBinder.ts`.
   - **Rack Player Web (`renderModuleHTML.ts` + `panelInteraction.ts`):** Réplica manual de `ManifestRenderer.ts` en el lado web con su propio sistema de eventos.

**Evidencia en `git status`:** 14 de los 22 ficheros modificados/nuevos sin commitear en `ABDOmegaUnified` (`VirtualRack.tsx`, `useRackLayout.ts`, `renderModuleHTML.ts`, `panelInteraction.ts`, `renderParity.spec.tsx`, `knobReadoutFromWasm.spec.ts`) intentaban cerrar grietas de geometría, defaults y eventos entre esos tres renderers.

---

## 8.3 Matriz de rescate aprobada

Aunque la app externa Next.js/React se descarta (`docs/07` §7.3), dentro de `omega-ui-core` y `host/ui` sí existen **~8.000 líneas en Vanilla TS/ES Modules y CSS puro** que encajan directamente con el stack `WebView2` sin React:

| Pieza | Acción | Volumen | Destino en `ABDModular` |
|---|---|---|---|
| Renderers puros de controles y chasis (`Knob/Port/Led/Slider/Switch/Display/ScopeRenderer`, `chassisRenderer`, `StyleResolver`, `panelGeometry`, `vars.css`, `controls.css`) | **RESCATAR** (copia limpia sin React ni referencias legacy) | ~5.500 L | `WebUI/src/core-ui/` |
| Motor de latiguillos SVG (`PatchCableManager`, `CableRenderer`, `CableInteraction`, `JackRegistry`, `cableConstants`) | **RESCATAR CASI ÍNTEGRO** | ~1.900 L | `WebUI/src/cables/` |
| Matriz de ruteo (`ModulePatchbayMatrix` + `patchbay/`) | **RESCATAR** | ~650 L | `WebUI/src/patchbay/` |
| **Monaco Editor + diagnósticos de auditoría** | **CONSERVAR OCULTO (lazy-load)** | Panel plegable bajo demanda (sin coste en el arranque normal) para auditar `.module.json`, `.abdmod` y el código `.axp` / `.pd` emitido | `WebUI/src/audit-drawer/` |
| Editor externo Next.js (`manifest-editor`, 49.947 L prod) + `ucaBridge` + `distillForJUCE` | **ADAPTAR EN FASE 2 A MODO IN-SITU Y JSON NATIVO** → Edición sobre el mismo DOM en `WebView2` leyendo y emitiendo directamente `.module.json` (sin YAML ni conversores intermedios) | 0 L de Next/React | `WebUI/src/faceplate-editor/` (Fase 2) |
| Compilación `.wasm` por módulo + `.acemm` YAML + `.contract.json` | **DESCARTAR** | 0 L | Sustituido por `.module.json` único (`docs/09`) + ABI C++ freestanding (`docs/07` §7.5) |

---

## 8.4 Cómo se elimina de raíz la desincronización en `ABDAXModular`

1. **Un solo binario / host de audio y C++ como verdad única del patch (`docs/07` §7.4):** JUCE 9.0.3 (`D:/desarrollos/juce`) ejecutando C++20 nativo con `ABDShared/Code` y envolviendo el patch completo en `ISoundEngine` (compatible con `ABDMCX0X`).
2. **Un solo `PanelRenderer` en `WebView2`:** Produce exactamente el mismo DOM `3U` tanto cuando tocas en el rack como cuando activas el modo *"Editar carátula"* sobre un módulo.
3. **Separación estricta entre contrato y carátula dentro de `.module.json` (`docs/09`):**
   - `metadata`, `params`, `ports`, `telemetry` y `export` mandan sobre el contrato y el perfil de exportación (`portable`, `visual_thru`, `visual_tap`, `desktop_only`).
   - Si el bloque `ui` se omite, `Auto-Faceplate` genera el panel en el acto con skin **Moog**, **Doepfer** o **Industrial ABD**.
   - Cuando el editor en Fase 2 genera/edita el bloque `ui` en JSON, solo posiciona y estiliza los `id` ya declarados en el módulo.
