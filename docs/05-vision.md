# 05 · La visión consolidada (`ABDAXModular`)

Documento normativo de producto y arquitectura de **`ABDAXModular`** (`https://github.com/ajabadia/ABDAXModular.git`), aprobado el **2 de diciembre de 2026**.

---

## 5.1 Qué es `ABDAXModular` en una frase

**Un sintetizador modular virtual de primera clase dentro de la suite `ABDSynths` (VST3 + Standalone sobre JUCE 9.0.3, `WebView2` y `ABDShared`), dispuesto en un mueble Eurorack de filas `3U` dinámicas con skins Moog/Doepfer/ABD, cables polifónicos estilo VCV, edición de carátulas in-situ, auditoría Monaco oculta y exportación de patches a fichero para Axoloti/Ksoloti (`.axp`) y Pure Data (`.pd`).**

---

## 5.2 Decisiones estructurales de producto y motor

### 1. Parte real de la familia `ABDSynths` (C++ manda, `WebView2` dibuja)
- **Motor nativo único en C++20 + JUCE 9.0.3 (`D:/desarrollos/juce`) con UI 100% `WebView2`:** Formatos **VST3** y **Standalone** desde el primer día, más envoltorio `ISoundEngine` para alojar patches completos dentro de `ABDMCX0X`.
- **C++ es el único dueño del patch:** La interfaz en `WebView2` (`juce::WebBrowserComponent` con backend `webview2` + `ABDShared::WebView2Bridge`) envía intenciones y pinta snapshots, leyendo medidores por `SpscRingBuffer` lock-free.
- **Una única fuente de verdad por módulo (`specs/modules/<id>.module.json`):** Evoluciona la parte limpia de `omega-schema-v7` / `.acemm` a JSON puro (`metadata`, `params`, `ports`, `telemetry`, `export` y bloque `ui` opcional; ver `docs/09-formatos-y-manifiestos.md`). De ahí salen `.gen.h`, el catálogo TS, el panel automático y las reglas de exportación.

### 2. Cables polifónicos estilo VCV + Reglas reales de Eurorack
- **Polifonía por cable (`1..16` canales):** En Fase 1 arrancamos con 1 voz activa, pero los buses de puerto y el ABI del módulo llevan desde el día 1 el número de canales activos (`channels = 1..16`). Cuando en fases posteriores `midi_cv` emita 4, 8 o 12 voces, el mismo cable transportará todas las voces sin clonar ni redibujar módulos en pantalla.
- **1 cable por entrada, múltiples cables por salida (*fan-out*):** Exactamente como en un Eurorack físico y en las redes `<net>` de Axoloti. Conectar un cable en una entrada ocupada sustituye al anterior; para sumar varias señales de audio o CV se emplea un módulo **`mixer`**.
- **Rango interno normalizado:** Audio bipolar `[-1.0, +1.0]` (`±5 V`), tono `V/Oct` (`0.0 = C4`, `+1.0 = +1 octava`), `Gate/Trigger` `[0.0, +1.0]` y `CV` bipolar `[-1.0, +1.0]` o unipolar `[0.0, +1.0]`.

### 3. Mueble Eurorack de `N` filas `3U` homogéneas (adiós al `1U`)
En `ABDOmegaUnified`, separar una fila superior pequeña (`1U`) de una inferior (`3U`) obligó a mantener dos geometrías, `forceUpper` y `RackRouter`. En `ABDAXModular`:
- **Todas las filas son `3U` estándar (`ancho = HP × 15 px`)** con raíles superior/inferior y laterales acordes a la skin.
- El mueble crece añadiendo nuevas filas `3U` conforme se incorporan módulos; los módulos sencillos o de utilidad simplemente usan anchuras compactas (`4 HP`, `6 HP`).
- Se conserva además la `PatchbayMatrix` rescatada como vista rápida complementaria de conexiones.

### 4. Dos niveles estéticos + Cajón oculto de Auditoría Monaco
- **Nivel 1 — *Auto-Faceplate* inmediato (Skins Moog y Doepfer A-100):** Cualquier módulo recién creado se dibuja automáticamente en `3U` desde su spec, alternando al vuelo entre estética **Moog** (panel negro texturizado, filetes blancos, knobs clásicos), **Doepfer** (aluminio cepillado, serigrafía negra, banda inferior de jacks) e **Industrial ABD**.
- **Nivel 2 — *Modo Edición de Carátula in-situ en JSON nativo*:** Rescatando las ~5.500 líneas puras de controles/chasis de `omega-ui-core` y las ~1.900 líneas de `PatchCableManager`, el editor se integra/adapta en Fase 2 para **leer y generar directamente `.module.json` (bloque `ui`)**, sin usar YAML ni conversores intermedios, operando sobre **el mismo DOM mientras suena el módulo**.
- **Cajón oculto con Monaco Editor (*lazy-load*):** Escondido bajo demanda para no penalizar la carga normal, permite auditar en caliente con validación JSON Schema el patch `.abdmod`, los manifiestos `.module.json`, diagnósticos y el código exportado `.axp` / `.pd`.

### 5. Formatos propios `.abdmod` / `.abdmodbank` y exportación a fichero (`.axp` / `.pd`)
- **Formatos nativos separados de `.abdbank` (`docs/09`):**
  - **`.abdmod`**: un patch modular individual en JSON limpio.
  - **`.abdmodbank`**: un banco/librería de patches modulares (no comparte extensión con `.abdbank` de `ABDNeuModMakr` / `ABDAudioLab` ni con los bancos SysEx de tamaño fijo de `ABDBankManager`).
- **Exportación pura a fichero (`.axp` para Ksoloti/Axoloti y `.pd` para Pure Data):**
  - De momento **solo exportamos ficheros** para abrirlos en `Ksoloti.exe` o Pure Data; cualquier conexión directa por USB con la placa queda fuera de prioridad (solo se explorará en el futuro si sobra tiempo).
  - Cada módulo declara `exportProfile`:
    - `portable`: traducción directa a objetos `.axo` / `.pd`.
    - `visual_tap` / `visual_thru` (vúmetros, osciloscopio): al exportar se omiten (si están en paralelo) o se puentean `in → out` automáticamente (si están en serie), informando en el resumen.
    - `desktop_only`: módulos exclusivos de PC; un semáforo discreto en la barra indica siempre si el patch actual es exportable a Axoloti.

---

## 5.3 Lo que NO volveremos a hacer (Reglas duras)

1. **Prohibido tener más de un motor de renderizado de paneles o filas de distinta altura (`1U` vs `3U`).** Todo es `3U` sobre un único `PanelRenderer` en `WebView2`.
2. **Prohibido tener más de una fuente de verdad de parámetros/puertos.**
3. **Prohibido exigir diseño gráfico manual para probar un módulo.** `Auto-Faceplate` es obligatorio y universal.
4. **Cero dependencias ni enlaces hacia `ABDOmegaUnified`.** Solo `ABDShared` como dependencia hermana.
