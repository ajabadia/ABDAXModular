# 03 · Postmortem de ABDOmegaUnified

Diagnóstico hecho leyendo el árbol, no desde el recuerdo. Si tu recuerdo es otro, el tuyo manda:
esto es lo que los ficheros dicen.

Medido el 2 de diciembre de 2026.

---

## 3.1 Los números

| | |
|---|---|
| Tamaño | **5.090 MB** (5 GB) |
| Ficheros | **60.955** |
| Módulos | **11** |
| Cajas | 4 (`engine`, `modules`, `host`, `web`) |
| Último commit | `1b95141`, 15 de octubre de 2026, rama `main` |
| Cambios sin commitear | **22** |
| Planes en la raíz | `PATCH_CABLES_IMPLEMENTATION_PLAN.md` (62,5 KB), `REFACTORING_PLAN.md` (65,9 KB), `PLUGIN_IMPROVEMENT_PLAN.md` (36,3 KB), `PATCH_CABLE_RESEARCH_FEASIBILITY.md` (7,7 KB) |

**172 KB de planes para 11 módulos.** Ahí está el proyecto entero en una frase: la documentación de
lo que se iba a hacer creció mucho más rápido que lo que se hizo.

Los 11 módulos: `vco`, `vcf`, `vca`, `adsr`, `lfo`, `midi_in`, `midi_2_cv`, `midi_trigger`,
`440demo`, `omega_lab_monitor`, `test_parity`. Entre todos, 172 KB de código y binarios.

---

## 3.2 El fallo concreto: tres fuentes de verdad

En `vco`, los mismos 8 parámetros (`waveform`, `coarse`, `fine`, `pulse_width`, `fm_amount`…) están
declarados **tres veces**:

| Sitio | Formato | Para qué |
|---|---|---|
| `vco.acemm` | YAML | La interfaz visual (label, min, max, default, choices, unidades) |
| `vco.cpp` | macros `OMEGA_PARAM(...)` **y** `enum ParamId` | El contrato del binario y los índices |
| `vco.contract.json` | JSON | Lo que se extrae del `.wasm` compilado |

Y para que las copias no se separen hay un test en CI, `check_manifest_parity.mjs`. Dentro de
`vco.cpp` hay dos listas (la tabla de macros y el `enum` que la indexa), así que en realidad son
cuatro listas en tres ficheros.

Con 11 módulos son 33 sitios donde tocar un knob. Con 40 módulos, 120. **Ese es el problema
gráfico**: no era dibujar cables, era que la interfaz no tenía de dónde salir. Cada módulo nuevo
obligaba a mantener tres descripciones sincronizadas a mano y un cuarto artefacto binario
(`.wasm` por módulo).

A eso se suma:

- **Cuatro cajas con junctions de NTFS.** Editar `modules/vco` afectaba a varias cajas a la vez; un
  cambio roto se propagaba sin aviso y sin `git status` que lo delatara.
- **`.wasm` versionado por módulo.** Un binario de 5,7 KB por módulo en el repo, regenerado a mano.
- **Host JUCE + UI Next.js + motor WASM** para 11 módulos: tres plataformas que mantener antes de
  tener un sonido que mereciera la pena.

---

## 3.3 Lo que sí se salvó

Los algoritmos están bien y documentados dentro de los `.cpp`. La versión vigente, sin embargo, ya
vive en `ABDShared/Code` (§3.6): de Omega se trae la lección, no el código. Esta tabla sirve para
saber qué se buscaba, no de dónde se copia:

| Módulo | Qué aporta |
|---|---|
| `vco` | PolyBLEP de 2º orden, 5 formas de onda (seno, tri, sierra, cuadrada, pulso), FM |
| `vcf` | Filtro de variable de estado (SVF) con saturación |
| `adsr` | Envolvente ADSR |
| `lfo` | LFO |
| `vca` | VCA con respuesta exponencial |
| `midi_in`, `midi_2_cv`, `midi_trigger` | Parseo MIDI → CV/gate/velocidad |

En `ABDModular` los tres módulos MIDI se consolidan en un solo `midi_cv` (`docs/06`).

Y el propio `vco.cpp` dice de dónde vienen: *"ported from ABDEep/ABDJUNiO601 DSP, re-derived
no-libm"*. Es decir, ya hay una tercera generación de estos algoritmos en tu workspace
(`ABDEep`, `ABDJUNiO601`). El código bueno existe tres veces; lo que nunca existió fue un sitio
pequeño donde viviera una sola.

---

## 3.4 La hipótesis del fracaso (ampliada tras auditoría de código)

No falló el DSP ni fallaron las primitivas gráficas. Falló la proporción y la multiplicación de motores:

```
infraestructura (4 cajas, 2 motores de audio, 3 renderers de UI, junctions, 3 contratos/módulo)
   ≫
producto (11 módulos, ningún instrumento terminado)
```

En concreto (ver desglose cuantitativo completo en `docs/08-auditoria-omega-ui.md`):

1. **Dos motores de audio distintos** con ciclos de vida incompatibles: C++/`WasmHostInterface` en JUCE frente a JS/`AudioWorklet` en Next.js.
2. **Tres motores de pintado e interacción para el mismo panel**: React + Framer Motion en `manifest-editor` (`CellNode.tsx`), Vanilla TS en JUCE (`ManifestRenderer.ts` + `ControlBinder.ts`) y una tercera réplica en `rack-player` (`renderModuleHTML.ts` + `panelInteraction.ts`). De los 22 ficheros sin guardar en `git status`, 14 son parches intentando cuadrar esa divergencia.
3. **50.000 líneas en un editor externo** que exigía maquetar coordenadas `(x, y)` y "destilar para JUCE" antes de disfrutar de un módulo nuevo.

**Reglas que se derivan de esto para `ABDModular`:**
- **Un único motor de audio** (C++20 en tiempo real sobre **JUCE 9** + `ABDShared/Code`).
- **Un único motor de renderizado de paneles** en la WebUI de JUCE 9, tanto para tocar como para editar carátulas in-situ.
- **Auto-Faceplate por defecto** (estética Moog / Doepfer desde el minuto cero): maquetar a mano una carátula pasa a ser opcional, nunca un requisito para que un módulo exista y suene.

---

## 3.5 Qué se descarta y qué se rescata por copia limpia

### Se descarta explícitamente:
- Las cuatro cajas y las junctions de NTFS hacia `ABDOmegaUnified`.
- El motor WebAssembly por módulo (`.wasm` `SIDE_MODULE` individuales).
- La app separada en Next.js 16 + React 19 y las capas pesadas del editor externo (blueprints con herencia genética `{{x + 10}}`, `distillForJUCE` y triple renderer).
- `check_manifest_parity.mjs` y el esquema de tres fuentes de verdad (`.acemm` + `.cpp` + `.contract.json`).

### Se rescata (copiado y limpiado dentro de `ABDModular`, sin enlazar `ABDOmegaUnified`):
- **Primitivas visuales puras de `omega-ui-core` (~5.500 líneas TS/CSS sin React):** `KnobRenderer`, `PortRenderer`, `LedRenderer`, `SliderRenderer`, `SwitchRenderer`, `DisplayRenderer`, `ScopeRenderer`, `chassisRenderer` (`3U`/`1U`, `HP × 15px`), `StyleResolver` y hojas CSS de controles.
- **Motor de latiguillos Eurorack (`host/ui/src/Components/cables/`, ~1.900 líneas Vanilla TS):** `PatchCableManager`, `CableRenderer`, `CableInteraction` y `JackRegistry` (catenarias SVG, clavijas, *ghosting*, tecla `[H]`, repulsión al cursor, mazos y *drag-to-patch*).
- **Matriz de Patchbay (`ModulePatchbayMatrix` + `patchbay/`, ~650 líneas Vanilla TS).**
- **Inspector/Auditor con Monaco Editor (oculto bajo demanda, *lazy-load*):** En lugar de ser la pantalla principal obligatoria, Monaco se conserva recogido en un panel/cajón de auditoría avanzada dentro del `WebView2` para inspeccionar, validar y auditar en vivo el JSON del patch (`.abdmod`), el `faceplate.json`, el `ModuleSpec` y el código XML/texto generado para `.axp` y `.pd`, sin penalizar el arranque normal del sintetizador.

En total, ~8.000 líneas limpias (5.500 + 1.900 + 650).

---

## 3.6 Fuente real del DSP

Los algoritmos DSP ya viven consolidados y testados en **`ABDShared/Code`** (`DspCore`, `SynthCore`, `DspEffects`, `Scope`), que es la biblioteca transversal oficial de toda la suite `ABDSynths`. `ABDModular` consume directamente `ABDShared` como cualquier otro sintetizador hermano (`ABDEep`, `ABDJUNiO601`, `ABDCZ101`, `ABDMS2000`), sin reinventar ni copiar los motores DSP de `ABDOmegaUnified`.
