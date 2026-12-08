# 09 · Formatos de fichero y especificación de manifiestos

Documento normativo de datos de **`ABDAXModular`**, acordado el **2 de diciembre de 2026**.

Fija de antemano todos los formatos de disco para evitar colisiones con otras herramientas de la suite (`ABDNeuModMakr`, `ABDAudioLab`, `ABDBankManager`) y define la evolución limpia del formato de manifiestos heredado de `ABDOmegaEditor` / `ABDOmegaUnified`.

---

## 9.1 Mapa de extensiones y por qué no se comparte `.abdbank`

En el ecosistema `ABDSynths`, la extensión `.abdbank` ya está ocupada por dos contratos incompatibles con un sintetizador modular:
1. **`ABDNeuModMakr` / `ABDAudioLab`:** Contenedor ZIP de muestras WAV PCM deduplicadas por FNV-1a (`nmm://contract/abdbank` v1.0.0).
2. **`ABDBankManager` (`bank-file.schema.v1.json`):** Bancos orientados a sintetizadores de arquitectura fija con volcados SysEx de tamaño constante (`patchDataSize` fijo en bytes y mapa plano `parameters`).

Un patch modular es un **grafo dinámico** de instancias, posiciones en filas `3U`, buses polifónicos y cables. Por ello `ABDAXModular` define extensiones propias e inequívocas:

| Extensión | Naturaleza | Quién lo lee / escribe | Propósito |
|---|---|---|---|
| **`.module.json`** | JSON canónico | Generador de build, C++, `WebView2`, Editor de carátulas (Fase 2) y Monaco | **Única fuente de verdad de un módulo** (contrato + portabilidad + `ui` opcional) |
| **`.abdmod`** | JSON canónico | Motor C++ (`ABDAXModular`) y cajón de auditoría Monaco | **Un patch modular individual** con fidelidad 100% (módulos, valores, cables, skin, voces) |
| **`.abdmodbank`** | Contenedor JSON / ZIP ligero | Gestor de bancos de `ABDAXModular` | **Banco o colección de patches `.abdmod`** (categorías, autor, tags, favoritos, notas y huella SHA-256) |
| **`.axp`** | XML (`<patch-1.0>`) | Exportador C++ → abierto en `Ksoloti.exe` | Exportación unidireccional de grafo hacia Axoloti Core / Ksoloti |
| **`.pd`** | Texto plano Pure Data | Exportador C++ → abierto en Pure Data | Exportación unidireccional de grafo hacia Pure Data |

> **Decisión sobre YAML vs. JSON en el editor:** No se construirá un conversor intermedio YAML → JSON. Cuando en la Fase 2 se integre/adapte el editor de manifiestos y carátulas, **el propio editor leerá y generará directamente `.module.json`**, eliminando `js-yaml` y permitiendo validación nativa inmediata contra JSON Schema en C++ y en el cajón oculto de Monaco.

---

## 9.2 El manifiesto de módulo: `.module.json` (evolución de `omega-schema-v7` / `.acemm`)

Tras auditar `omega-schema-v7.json` (`_Deprecados/ABDOmegaEditor`) y los `.acemm` `7.2.3` (`ABDOmegaUnified`), conservamos intacto el vocabulario que ya entienden las ~5.500 líneas de primitivas visuales rescatadas (`metadata`, `params`, `ports` y la gramática `containers` + `controls` + `presentation` + `attachments`), aplicando **cinco limpiezas estructurales**:

| Aspecto | En `omega-schema-v7` / `.acemm` | En `.module.json` (`ABDAXModular` v1) |
|---|---|---|
| Bloque `ui` | **Obligatorio** (forzaba controles `hidden` fuera del panel) | **Opcional**: si se omite, `Auto-Faceplate` genera en memoria ese mismo árbol `ui` con skin Moog o Doepfer |
| Modelo visual | Doble (`ui.controls` plano conviviendo con `ui.tree` / `nodes` UCA) | **Único**: `containers` + `controls` sobre rejilla de `5 px` |
| Geometría de rack | `slot: top/main` y `height_mode: 1U/3U` | **Solo `hp` entero** (todas las filas del mueble son `3U` estándar: `ancho = hp × 15 px`) |
| Artefactos externos | `resources.wasm` y `resources.contract` obligatorios | **Eliminados**: `.module.json` **es** el contrato del que se generan `.gen.h` y TS |
| Telemetría y Exportación | LEDs bindeados sin declarar; sin metadatos hardware | Bloques explícitos **`telemetry`** (salidas C++ → UI) y **`export`** (Axoloti / Pure Data) |

### Ejemplo completo con `Auto-Faceplate` (sin bloque `ui` manual)

Con solo esto, el módulo ya compila en C++, aparece en el navegador de módulos, se dibuja automáticamente en estilo Moog o Doepfer y sabe exportarse a Axoloti y Pure Data:

```json
{
  "schemaVersion": "1.0",
  "id": "vco",
  "metadata": {
    "name": "ABD VCO (PolyBLEP)",
    "family": "osc",
    "version": "1.0.0",
    "description": "Oscilador analógico virtual PolyBLEP con sub-oscilador, FM y PWM",
    "tags": ["oscillator", "polyblep", "analog"],
    "rack": { "hp": 10 }
  },
  "params": {
    "waveform": {
      "label": "Wave",
      "min": 0,
      "max": 4,
      "default": 2,
      "choices": [
        { "label": "Sine", "value": 0 },
        { "label": "Triangle", "value": 1 },
        { "label": "Saw", "value": 2 },
        { "label": "Square", "value": 3 },
        { "label": "Pulse", "value": 4 }
      ]
    },
    "coarse": { "label": "Coarse", "min": -24, "max": 24, "default": 0, "step": 1, "units": "st" },
    "fine": { "label": "Fine", "min": -100, "max": 100, "default": 0, "units": "ct" },
    "pulse_width": { "label": "PW", "min": 0.05, "max": 0.95, "default": 0.5, "units": "" },
    "fm_amount": { "label": "FM Amt", "min": 0.0, "max": 1.0, "default": 0.0, "exponent": 2, "units": "" }
  },
  "ports": [
    { "id": "v_oct", "label": "V/OCT", "direction": "in", "type": "cv" },
    { "id": "fm", "label": "FM", "direction": "in", "type": "cv" },
    { "id": "pwm", "label": "PWM", "direction": "in", "type": "cv" },
    { "id": "sync", "label": "SYNC", "direction": "in", "type": "gate" },
    { "id": "out", "label": "OUT", "direction": "out", "type": "audio" },
    { "id": "sub_out", "label": "SUB", "direction": "out", "type": "audio" }
  ],
  "telemetry": [],
  "export": {
    "profile": "portable",
    "axoloti": {
      "object": "osc/brds/saw",
      "paramMap": { "coarse": "pitch" },
      "portMap": { "v_oct": "pitch", "out": "wave" }
    },
    "puredata": {
      "object": "phasor~"
    }
  }
}
```

### Campo opcional `polyphonyCeilings`

Módulos con varios motores de síntesis pueden declarar cuántas voces renderiza como máximo cada motor, en vez de cablear esos números en el DSP. Es una lista de enteros (1-64), un valor por índice de modelo; si el manifiesto declara `params.model` con opciones, la lista debe tener exactamente una entrada por modelo. El generador lo emite como `spec::kPolyphonyCeilings` y `spec::polyphonyCeiling(moduleId, model, fallback)`.

```json
"polyphonyCeilings": [
  16, 16, 16, 16, 16, 16, 16, 16,
  16, 16, 16, 16, 16, 16, 8, 16,
  16, 16, 8, 8, 8, 4, 4, 16
]
```

### Bloque opcional `ui` (generado por el Editor de Carátulas en Fase 2)

Cuando se personaliza la carátula de un módulo, el editor añade o actualiza el bloque `ui` dentro del mismo JSON (o en `<id>.faceplate.json` fusionable), manteniendo exactamente la gramática de `containers`, `controls`, `presentation` y `attachments` de tus renderers rescatados:

```json
{
  "ui": {
    "skin": "industrial",
    "layout": {
      "gridSnap": 5,
      "containers": [
        { "id": "main", "label": "VCO", "pos": { "x": 5, "y": 5 }, "size": { "w": 140, "h": 370 }, "variant": "panel" }
      ]
    },
    "controls": [
      {
        "id": "knob_coarse",
        "bind": "coarse",
        "pos": { "x": 40, "y": 35 },
        "presentation": {
          "container": "main",
          "component": "knob",
          "variant": "B_cyan",
          "size": { "w": 36, "h": 36 },
          "attachments": [{ "type": "label", "position": "bottom", "text": "COARSE" }]
        }
      }
    ]
  }
}
```

### Ejemplo de módulo visual con bypass automático en exportación (`vu_scope`)

```json
{
  "schemaVersion": "1.0",
  "id": "vu_scope",
  "metadata": {
    "name": "VU & Scope Monitor",
    "family": "telemetry",
    "version": "1.0.0",
    "rack": { "hp": 10 }
  },
  "params": {
    "timebase": { "label": "Time/Div", "min": 0.1, "max": 10.0, "default": 1.0, "units": "x" },
    "gain": { "label": "Gain", "min": 0.1, "max": 4.0, "default": 1.0, "units": "x" }
  },
  "ports": [
    { "id": "in", "label": "IN", "direction": "in", "type": "audio" },
    { "id": "thru", "label": "THRU", "direction": "out", "type": "audio" }
  ],
  "telemetry": [
    { "id": "rms_db", "kind": "scalar" },
    { "id": "clip", "kind": "led" },
    { "id": "wave_stream", "kind": "scope_tap" }
  ],
  "export": {
    "profile": "visual_thru",
    "bypassBridge": { "fromIn": "in", "toOut": "thru" }
  }
}
```
> Al exportar a `.axp` o `.pd`, el exportador lee `"profile": "visual_thru"` y `"bypassBridge"`, elimina `vu_scope` del archivo hardware y une directamente el cable que entraba en `in` con los destinos que salían de `thru`.

---

## 9.3 El formato de patch individual: `.abdmod`

Escrito y leído exclusivamente por el motor C++ (`docs/07` §7.4). Expresa la topología exacta del mueble de `N` filas `3U`, los parámetros actuales y los cables (respetando la regla de 1 cable por entrada):

```json
{
  "format": "abdmod",
  "schemaVersion": 1,
  "metadata": {
    "name": "Classic Moog Bass",
    "author": "ABD",
    "category": "Bass",
    "tags": ["mono", "ladder", "axoloti-ready"],
    "notes": "Bajo monofónico clásico exportable a Axoloti Core.",
    "createdAt": "2026-12-02T14:00:00Z",
    "modifiedAt": "2026-12-02T14:00:00Z"
  },
  "engine": {
    "polyphonyVoices": 1,
    "rackSkin": "moog"
  },
  "rack": {
    "rowWidthHp": 84,
    "modules": [
      {
        "instanceId": "m_midi",
        "moduleId": "midi_cv",
        "row": 0,
        "hpPos": 0,
        "params": { "channel": 0, "bend_range": 2 }
      },
      {
        "instanceId": "m_vco1",
        "moduleId": "vco",
        "row": 0,
        "hpPos": 6,
        "params": { "waveform": 2, "coarse": -12, "fine": 0, "pulse_width": 0.5, "fm_amount": 0.0 }
      },
      {
        "instanceId": "m_vcf1",
        "moduleId": "vcf",
        "row": 0,
        "hpPos": 16,
        "params": { "cutoff": 620.0, "resonance": 0.35, "env_amt": 0.65 }
      }
    ]
  },
  "cables": [
    {
      "id": "c1",
      "from": { "instance": "m_midi", "port": "v_oct" },
      "to": { "instance": "m_vco1", "port": "v_oct" },
      "color": "#00f0ff",
      "normalled": false
    },
    {
      "id": "c2",
      "from": { "instance": "m_vco1", "port": "out" },
      "to": { "instance": "m_vcf1", "port": "in" },
      "color": null,
      "normalled": true
    }
  ]
}
```

> **Nota sobre `"normalled": true` (soporte nativo para presets semimodulares, ver `docs/11` §11.2):** Una conexión marcada como `normalled: true` actúa como el cableado interno trasero (*switching jack*) de un sintetizador semimodular (tipo Neutron o MS-20): no dibuja latiguillo colgante tapando el frontal (salvo en la vista de inspección de rutas internas) y se desconecta automáticamente mientras el usuario enchufe un cable manual en esa misma entrada.

---

## 9.4 El formato de banco modular: `.abdmodbank`

Agrupa múltiples patches `.abdmod` en una sola librería portable con metadatos de catalogación, huella SHA-256 para evitar duplicados y filtrado rápido por compatibilidad hardware (`axolotiCompatible`):

```json
{
  "format": "abdmodbank",
  "schemaVersion": 1,
  "bank": {
    "id": "b7e2c1d0-8a4f-4c3a-9f1a-0123456789ab",
    "name": "ABDAX Factory Vol. 1",
    "author": "ABD Virtual Instruments",
    "description": "Colección inicial para ABDAXModular",
    "isFactory": true,
    "createdAt": "2026-12-02T14:00:00Z",
    "patchCount": 1
  },
  "entries": [
    {
      "index": 0,
      "id": "p_001",
      "name": "Classic Moog Bass",
      "category": "Bass",
      "tags": ["mono", "ladder"],
      "isFavorite": true,
      "rating": 5,
      "axolotiExportStatus": "compatible",
      "fingerprint": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      "patch": { "...objeto .abdmod íntegro..." : "..." }
    }
  ]
}
```

*(Si en fases futuras algún módulo incorpora recursos binarios pesados por patch, `.abdmodbank` admite empaquetarse como ZIP con `bank.json` en la raíz + `patches/*.abdmod`, manteniendo la misma estructura lógica).*
