# Build de `KsolotiLib/abdsynths/` desde `Source/DSP/Primitives/`

> Flujo reproducible para empaquetar los núcleos DSP `float`-only del plugin como objetos `.axo` de Ksoloti 1.1.0 (STM32F429), según el contrato de [18 · Estrategia DSP compartido](18-estrategia-dsp-compartido-pd-ksoloti.md) §18.1.

---

## 1. Qué hace el sincronizador

`scripts/sync_ksoloti_lib.mjs` (solo `node:*`) es la única vía de entrada de código C++ a la librería de Ksoloti:

1. **Lee** todos los `.hpp` de `Source/DSP/Primitives/`.
2. **Lintea** cada cabecera con `lintEmbeddedHeader(sourceText, filename)` (reglas en §3). Si una sola cabecera falla, **no se escribe nada**: el script lanza el informe `cabecera -> L<línea> <regla>` y sale con código 1.
3. **Copia** las cabeceras a `<outDir>/abdsynths/dsp_core/`.
4. **Genera** los wrappers `.axo` con `generateAxo` de [`scripts/gen_axo_stub.mjs`](../scripts/gen_axo_stub.mjs), reutilizando los manifiestos `.module.json` ya existentes.

| `.axo` | Cabecera | Manifiesto | Clase C++ |
| :--- | :--- | :--- | :--- |
| `abdsynths/wavefolder.axo` | `abd_wavefolder.hpp` | `specs/wave5/wavefolder.module.json` | `abd::dsp::Wavefolder` |
| `abdsynths/slew_glide.axo` | `abd_slew.hpp` | `specs/modules/slew_glide.module.json` | `abd::dsp::SlewLimiter` |

`abd_bob_filter.hpp` se sincroniza como cabecera compartida aunque todavía no tenga wrapper propio: queda disponible para un `.axo` futuro (`bob~` de Pd Vanilla, §18.3) sin duplicar el algoritmo.

El `.axo` solo expone los params que el núcleo acepta: `wavefolder.axo` declara únicamente `drive`, el único argumento de `Wavefolder::setParamsNormalized(float)`, mientras que `symmetry`, `tone` y `tune` siguen en `specs/wave5/wavefolder.module.json` para el plugin de escritorio. Esa lista vive en `WRAPPERS[].params` y fija a la vez las etiquetas `<params>` del patcher y los argumentos de `core.setParamsNormalized(...)`.

---

## 2. Estructura generada y comandos

```text
KsolotiLib/
└── abdsynths/
    ├── wavefolder.axo
    ├── slew_glide.axo
    └── dsp_core/
        ├── abd_bob_filter.hpp
        ├── abd_slew.hpp
        └── abd_wavefolder.hpp
```

Cada `.axo` importa su núcleo con la ruta nativa de Ksoloti:

```xml
<includes>
   <include>./dsp_core/abd_wavefolder.hpp</include>
</includes>
```

Comandos (desde la raíz del repo):

```bash
node scripts/sync_ksoloti_lib.mjs                 # sincroniza en KsolotiLib/ (por defecto)
node scripts/sync_ksoloti_lib.mjs --dry-run       # lint + plan, sin escribir en disco
node scripts/sync_ksoloti_lib.mjs --audio-loops   # lint + avisos de coste por muestra
node scripts/sync_ksoloti_lib.mjs --out ../tmp/KsolotiLib
node --test scripts/sync_ksoloti_lib.test.mjs     # tests del sincronizador
node --test scripts/*.test.mjs                    # suite completa de scripts/
```

La escritura es idempotente: si el destino ya tiene el mismo contenido byte a byte no se reescribe, así que un segundo `sync` deja `written` vacío y no toca las fechas de modificación. En Ksoloti hay que añadir la carpeta `abdsynths/` como ruta de objetos en *Preferencias* antes de que los objetos aparezcan en el patcher (§18.2, perfil «Pack ABD»).

---

## 3. Reglas del lint de portabilidad

`lintEmbeddedHeader` devuelve `{ filename, ok, errors }`, con `errors[] = { line, rule, message, text }`. El análisis se hace **sin comentarios** (`//` y `/* … */`, incluso multilínea): la prosa puede citar `double` o `0.5` sin romper el build.

| `rule` | Patrón rechazado | Motivo |
| :--- | :--- | :--- |
| `double` | palabra `double` | Cortex-M4F solo tiene FPU de precisión simple; `double` se emula por software (§18.1.1) |
| `std::clamp` | `std::clamp` | no existe en el toolchain embebido; el núcleo debe traer su propio `clampf` |
| `stl` | `<vector>`, `<string>`, `<iostream>` | sin STL, excepciones ni RTTI en `arm-none-eabi-g++` (§18.1.1) |
| `new` | palabra `new` | 0 asignaciones dinámicas en la MCU (§18.1.3) |
| `malloc` | `malloc(` | 0 asignaciones dinámicas en la MCU (§18.1.3) |
| `throw` | palabra `throw` | excepciones deshabilitadas en Ksoloti |
| `float-suffix` | `0.5`, `1e-3`, `.25`, `2.` | un literal sin `f` se promociona a `double` y arruina el rendimiento de la FPU (§18.1.1) |

`<cmath>` sí está permitido: los núcleos usan `std::pow` y `std::fabs`, y el toolchain de Ksoloti provee esas funciones en `float` (el seno rápido de `abd_wavefolder.hpp` ya no llama a `std::floor`: resuelve el *wrap* con un cast a `int`). Las reglas se aplican sobre el estado actual del directorio, así que cualquier primitiva nueva queda cubierta automáticamente al añadir el `.hpp`.

### Avisos de coste (`--audio-loops`)

`lintEmbeddedHeader(texto, fichero, { audioLoops: true })` añade `warnings[]` con la misma forma que `errors[]`. Nunca bloquean el sync ni cambian `ok`: son consejos de rendimiento.

| `rule` | Patrón | Motivo |
| :--- | :--- | :--- |
| `pow-in-audio-loop` | `std::pow(` | una llamada a libm por muestra en el bucle de audio |
| `floor-in-audio-loop` | `std::floor(` | redondeo por software en Cortex-M4F; basta un cast a `int` |
| `sin-in-audio-loop` | `std::sin(` | libm por muestra; en MCU se sustituye por tabla o polinomio |
| `cos-in-audio-loop` | `std::cos(` | ídem; si hacen falta seno y coseno, una sola tabla |
| `exp-in-audio-loop` | `std::exp(` | libm por muestra; aproximar o precalcular la constante en k-rate |

Heurística (`scripts/lib/audio_loop_lint.mjs`): se localizan bucles (`for`/`while` con bloque) y funciones del propio `.hpp` contando llaves, y avisa cualquier llamada que esté dentro de un bucle o de una función alcanzada desde uno (`processBlock` → `processSample` → `fastSinHalfPi`). Los tres núcleos reales salen limpios: el seno rápido ya no usa `std::floor` y el `std::pow` de `abd_slew.hpp` es k-rate, así que hoy solo avisaría una cabecera que reintroduzca libm por muestra. Limitaciones: un bucle de una sola línea sin llaves no se detecta y las funciones definidas fuera de la cabecera no se siguen.

---

## 4. Contrato de las cabeceras y de los wrappers

- Bloque de 16 muestras (`kBlockSize = 16`, `48 kHz / 16 = 3 kHz` de k-rate), sin asumir buffers de 64 muestras (§18.1.2).
- Estado del núcleo en pila dentro del `.axo` (`abd::dsp::X core;`), sin `new` ni `malloc` (§18.1.3).
- Conversión Q27 ↔ `float` exclusivamente en `<code.krate>` / `<code.srate>`: `/134217728.0f` a la entrada y `__SSAT((int32_t)(out * 134217728.0f), 28)` a la salida (§18.1.4).
- `uuid` del `.axo` derivado de `id|clase|include` normalizado: regenerar el wrapper no cambia la identidad del objeto en los patches existentes.

---

## 5. Limitaciones conocidas

- **Params por wrapper**: `generateAxo` emite `core.setParamsNormalized(...)` con los params del manifiesto que recibe, así que el sincronizador le pasa una copia del manifiesto limitada a `WRAPPERS[].params`, en ese orden. `wavefolder.axo` pasa solo `drive`; `symmetry`, `tone` y `tune` no viajan a la MCU hasta que el núcleo los implemente. Si un nombre de la lista no existe en el manifiesto, el sync aborta antes de escribir. `slew_glide.axo` pasa los 3 del suyo (`rise`, `fall`, `mode`): el arity encaja con `setParamsNormalized(riseNorm, fallNorm, shapeNorm)`, pero `mode` es una elección slew/glide y el núcleo la interpreta como `shape` (`-1…1`), así que ese mapeo sigue pendiente de revisión.
- **Sin verificación en placa**: el flujo no compila con `arm-none-eabi-g++` ni carga en Ksoloti. Ese paso sigue siendo manual (compilar el `.axo` desde el IDE con `abdsynths/` en Preferencias).
- **Raíz `<objdefs>` sin `appVersion`**: el parser local (`scripts/ksoloti_axo_parser.mjs`) exige el literal `<objdefs>`; la versión 1.1.0 viaja como comentario XML y en el `.module.json`.
- **`parseAxo` no lee `description`** de puertos ni params: los tests comparan `tag`/`name`, no las etiquetas visibles en el patcher.

---

## 6. Verificación

```bash
node --test scripts/sync_ksoloti_lib.test.mjs
```

Cubre: las tres cabeceras reales pasan el lint; rechazo de `double`, `std::clamp`, `<vector>` y `malloc(`; literales sin `f`; comentarios ignorados; generación en `os.tmpdir()` de `abdsynths/dsp_core/*.hpp` + los dos `.axo` parseables con `parseAxo` (inlets, outlets y params intactos); el wrapper de `wavefolder` con `drive` como único param y `setParamsNormalized(drive)`; `--dry-run` sin efectos; los avisos de `--audio-loops` (`pow`/`floor`/`sin`/`cos`/`exp` dentro de bucles y funciones alcanzadas, sin falsos positivos k-rate); y aborto sin escritura cuando una cabecera no es portable.
