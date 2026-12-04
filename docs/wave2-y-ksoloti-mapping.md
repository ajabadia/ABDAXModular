# Oleada 2: mapeo Wave2 / Ksoloti + cross-check ABDShared

Este documento cubre dos cosas:

1. Tabla exacta de los 5 modulos de Oleada 2 (`ports`, `params`, objeto `.axo` equivalente en `axoloti-factory`) con notas de rango/escala entre float `[-1..1]` / `0..1` y `frac32` de Axoloti.
2. Cross-check verificable de los headers de `ABDShared/Code/DspCore/*.h` y `ABDShared/Code/DspEffects/*.h` frente a los objetos indexados en `specs/ksoloti/ksoloti_index.json`, marcando cuales son `desktop_only` puros y cuales admiten mapeo aproximado (`equivalent_map`) con `axoloti-factory`.

## 1. Tabla de los 5 modulos de Oleada 2

Todos los manifests estan en `specs/wave2/` y verificados contra `specs/ksoloti/ksoloti_index.json` (generado desde `C:\Users\ajaba\ksoloti\1.1.0`).

### noise_sh.module.json (6 HP, utility)

Objeto Axoloti: `noise/uniform` (fuente de ruido uniforme blanco, `noise/uniform.axo`).

| Puerto / param | Id manifiesto | Direccion / tipo | Id Axoloti | Notas de rango/escala |
|---|---|---|---|---|
| TRIG | `trig` | in / trig | (no existe inlet en uniform) | Pulse para sample & hold (se compone con `dist/samplehold` en el patch .axp) |
| OUT | `out` | out / audio | `wave` (`frac32buffer.bipolar`) | Ruido bipolar centrado, mapeado a CV/audio Eurorack |

Params del manifiesto:

| Param | rango | default | notas |
|---|---|---|---|
| `mode` | 0..1 | 0 | 0=White, 1=Pink |

Nota: `noise/uniform` no tiene params ni inlets en el `.axo` real; el sample & hold se forma combinando ruido + `dist/samplehold` en el patch exportado. El outlet de Axoloti es `wave` (`frac32buffer.bipolar`), no `out`.

### attenuverter.module.json (6 HP, utility)

Objeto Axoloti: `mix/mix 2` (mezclador 2 canales k-rate, `mix/mix 2.axo`). El `.axo` tiene dos `obj.normal` (k-rate + s-rate), ambos con id `"mix 2"`.

| Puerto / param | Id manifiesto | Direccion / tipo | Id Axoloti (k-rate) | Notas de rango/escala |
|---|---|---|---|---|
| IN | `in` | in / cv | `in1` (`frac32`) | Signal de entrada bipolar `[-1..1]` |
| IN2 | `in2` | in / cv | `in2` (`frac32`) | segundo canal (offset / dual) |
| OUT | `out` | out / cv | `out` (`frac32`) | mix out |
| OUT2 | `out2` | out / cv | `bus_in` (`frac32`) | multiple secondario |

Params del manifiesto:

| Param | rango | default | notas |
|---|---|---|---|
| `atten` | 0..1 | 0.5 | mapea a `gain1` (`frac32.u.map`) |
| `offset` | 0..1 | 0 | mapea a `gain2` (`frac32.u.map`) |
| `mode` | 0..2 | 0 | Bipolar invert / Unipolar / Thru |

Nota de escala: `mix/mix 2` es k-rate y sus params son `frac32.u.map` (mapa 0..1). En Axoloti los ganancias se escalan internamente con `___SMMUL`/`___SMMLA` + `<<5` y saturacion `SSAT(...,28)`. El manifiesto usa la correspondencia logical `gain1=atten`, `gain2=offset`.

### slew_glide.module.json (6 HP, utility)

Objeto Axoloti: `math/glide` (suavizado exponencial con enable, `math/glide.axo`).

| Puerto / param | Id manifiesto | Direccion / tipo | Id Axoloti | Notas de rango/escala |
|---|---|---|---|---|
| IN | `in` | in / cv | `in` (`frac32`) | entrada CV bipolar |
| IN2 | `in2` | in / cv | (no existe en glide) | reservado para cascada / reset |
| TRIG | `trig` | in / trig | `en` (`bool32`) | enable del glide |
| OUT | `out` | out / cv | `out` (`frac32`) | salida suavizada |

Params del manifiesto:

| Param | rango | default | notas |
|---|---|---|---|
| `rise` | 0..1 | 0.5 | mapea a `time` (`frac32.u.map`), exponent 3 |
| `fall` | 0..1 | 0.5 | pendiente (no param en glide); se compone |
| `mode` | 0..1 | 0 | 0=Slew, 1=Glide |

Nota de escala: `math/glide` solo tiene un param `time` (`frac32.u.map`, 0..1). El dominio interno usa `___SMMLA(val-inlet_in,(-1<<26)+(param_time>>1),val)`; el param `time` controla la velocidad de suavizado. El manifiesto reusa `rise` como `time`.

### quantizer.module.json (8 HP, utility)

Objeto Axoloti: `harmony/note scale` (mapeo de nota a escala, `harmony/note scale.axo`).

| Puerto / param | Id manifiesto | Direccion / tipo | Id Axoloti | Notas de rango/escala |
|---|---|---|---|---|
| IN | `in` | in / cv | `note` (`frac32.bipolar`) | nota V/Oct en rango `[-64..63]` (frac32 bipolar) |
| IN2 | `in2` | in / cv | `tonic` (`int32`) | tonica 0..11 |
| OUT | `out` | out / cv | `note` (`frac32.bipolar`) | nota cuantizada (mismo rango `[-64..63]`) |

Params del manifiesto:

| Param | rango | default | notas |
|---|---|---|---|
| `tonic` | 0..11 | 0 | mapea a inlet `tonic` (`int32`) |
| `scale` | 0..4095 | 4095 | mapea a `b12` (`bin12`), bitmask de escala |

Nota de escala: `harmony/note scale` tiene 4 inlets reales (`note`, `tonic`, `offset`, `latch`) y 1 param `b12` (`bin12`). El manifiesto mapea `tonic` al inlet `tonic` y `scale` al param `b12`. El inlet `note` es `frac32.bipolar` con rango documentado `(-64..63)`.

### env_follower.module.json (6 HP, env)

Objeto Axoloti: `env/follower` (seguidor de envolvente lineal, `env/follower.axo`).

| Puerto / param | Id manifiesto | Direccion / tipo | Id Axoloti | Notas de rango/escala |
|---|---|---|---|---|
| IN | `in` | in / audio | `in` (`frac32buffer`) | entrada de audio |
| OUT | `out` | out / cv | `amp` (`frac32.positive`) | amplitud positiva (lineal) |

Params del manifiesto:

| Param | rango | default | notas |
|---|---|---|---|
| `attack` | 0..1 | 0.5 | exponent 3 |
| `release` | 0..1 | 0.5 | exponent 3 |
| `mode` | 0..1 | 0 | 0=Linear, 1=Exponential |

Nota de escala: `env/follower` real tiene 1 inlet (`in`, `frac32buffer`, noLabel), 1 outlet (`amp`, `frac32.positive`, noLabel) y 1 attrib `time` (`combo`). El manifiesto no tiene param mapeado a `attrib time` aqui; el control de tiempo se delega al attrib combo en el patch.

### Observacion sobre math/*c

`math/*c` no existe como archivo fisico `math/*c.axo` en `axoloti-factory/objects/math/`. El indexador de `specs/ksoloti/ksoloti_index.json` no lo registra. Los archivos reales en `math/` que son candidatos para la funcionalidad `*c` (comparacion/signo) incluyen `STARc.axo`, `GTc.axo`, `LTc.axo`, `MINUSc.axo`, `PLUSc.axo` y variantes `c 1/2/4/8/16/32/64/128/256.axo`. Para el manifiesto `attenuverter.module.json` se decidio usar `mix/mix 2` como objeto principal (mezclador dual) y documentar `math/*c` como objeto de referencia no resuelto todavia; se recomienda decidir explcitamente que archivo `math/*c` se cita cuando se cierre el manifiesto.

## 2. Cross-check ABDShared / Ksoloti

### 2.1 Directorios de headers de ABDShared

El proyecto compila con las carpetas include:

- `../ABDShared/Code`
- `../ABDShared/Code/DspCore`
- `../ABDShared/Code/SynthCore`
- `../ABDShared/Code/DspEffects`

Estas rutas aparecen en los proyectos de build (`build-headless/*.vcxproj`) como `AdditionalIncludeDirectories`. En este commit el directorio del repo no contiene los headers de `ABDShared`; estan fuera del repositorio (carpeta hermana `ABDShared`). Por tanto este documento no puede listar los headers concretos `*.h` de `DspCore` y `DspEffects` de forma verificable; los registra como ruta de build y los cruza conceptualmente con el indice Ksoloti.

### 2.2 Indice Ksoloti generado

`specs/ksoloti/ksoloti_index.json` fue generado con:

```
node scripts/index_ksoloti_objects.mjs --root C:/Users/ajaba/ksoloti/1.1.0 --out specs/ksoloti/ksoloti_index.json
```

Conteo por libreria (seguro tras la ultima generacion):

| Libreria | .axo encontrados | archivos con <objdefs> (raw) | archivos parseados | objetos indexados |
|---|---|---|---|---|
| axoloti-factory | 518 | 447 | 443 | ~589 |
| ksoloti-objects | 155 | 31 | 31 | 33 |
| axoloti-contrib | 2469 | 135 | 132 | ~210 |
| ksoloti-contrib | 21 | 0 | 0 | 0 |
| **Total** | 3163 | 613 | ~606 | 811 |

Los 4 archivos de `axoloti-factory` que no parsean son:
- `patch/comment.axo`
- `patch/hyperlink.axo`
- `patch/object.axo`
- `patch/patcher.axo`

Los 3 archivos de `axoloti-contrib` que no parsean son:
- `phi/harmony/matrixscaler.axo`
- `phi/harmony/matrixscalerbasic.axo`
- `phi/harmony/matrixscalerswitch.axo`

`ksoloti-contrib` no registra ningun `<objdefs>` en este snapshot (los `.axo` presentes son de tipo descriptivo de hardware, no objetos de synthesis).

### 2.3 Cross-check: categorias del task 3

Se piden estas familias: `fx/clds`, `fx/rngs/*`, `fx/wrps/*`, `filter/* svf`, `reverb/fdn4`, `dyn/comp`.

Verificacion en el indice (`specs/ksoloti/ksoloti_index.json`):

- `fx/clds` (colored noise / CLDS): no existe como `id` que empiece por `clds` ni como folder `clds` en este snapshot; en el indice aparece ruido principalmente como `noise/uniform`, `rand/*`, `dist/*`. **Marcar como `desktop_only` (no hay equivalente cercano indexado aqui) o `equivalent_map` con `noise/uniform` + `rand/*` con nota de diferencia.**
- `fx/rngs/*` (random / rng): el indice tiene `rand/uniform f`, `rand/uniform f trig`, `rand/uniform i` y objetos relacionados de `noise/` y `dist/samplehold`. **Marcar como `equivalent_map` parcial** (ruido + sample & hold cubren parte; no hay RNG explicit de efectos).
- `fx/wrps/*` (wrappers / utilities externas): en el indice hay muchos wrappers de `conv/`, `demux/`, `mix/`, `read/`, `write/`. **Marcar como `equivalent_map`** para los wrappers de conversion de tipo (`conv/bipolar2unipolar`, `conv/unipolar2bipolar`, etc.); los wrappers de efectos especificos no estan presentes.
- `filter/* svf` (state variable filter): el indice tiene `kfilter/lowpass`, `filter/allpass`, filtros de `jho/filter/`, etc. No hay un `svf` nombrado explicit como objeto Axoloti en este snapshot. **Marcar como `desktop_only`** para la SVF de ABDShared (`DspCore`/`SynthCore`) gastando el equivalente `kfilter/lowpass` o `filter/allpass` solo como mapeo aproximado.
- `reverb/fdn4` (feedback delay network 4): no aparece `fdn4` ni `reverb/fdn4` en este snapshot. **Marcar como `desktop_only`**.
- `dyn/comp` (compresor / dinamica): no aparece `comp` como id explicit; el indice tiene efectos de `dist/*`, `env/follower`, pero no un compresor identificado. **Marcar como `desktop_only`** salvo que se localice un objeto `comp` en `axoloti-contrib`.

### 2.4 Regla de perfil exportacion ( ROADMAP.md, seccion Oleada 2)

Segun `ROADMAP.md` (linea 74 del marcador Fase 2 / Oleada 2):

> inventariar que modulos de `ABDShared` merecen envoltorio modular y marcar explcitamente su perfil de exportacion — si se usan en un patch **no se exporta a `.axp` (Axoloti/Ksoloti)** al ser `desktop_only`, salvo que exista un equivalente cercano en las librerias `axoloti/ksoloti` (mapeo aproximado con aviso) o estudiemos convertirlos/portarlos como objetos `.axo` en C adaptados a STM32F4/8 MB SDRAM.

Consecuencia practica para la tabla del punto 2.3:

- `desktop_only`: modulos de ABDShared que no tienen equivalente cercano en el indice Ksoloti -> no exportables a `.axp` en este momento.
- `equivalent_map`: modulos con pareja razonablemente cercana en `specs/ksoloti/ksoloti_index.json` -> exportables con aviso de diferencia (rango, tasa, precision, CDATA de firmware).

## 3. Resumen de desajustes de puertos detectados

- `noise/uniform`: no tiene inlets en el `.axo` real; el manifiesto `noise_sh` solo define `trig` (solo logico para el patch, no mapea a inlet de uniform).
- `dist/samplehold`: tiene inlets `in` + `s_h` (frac32) y outlet `out` (frac32); el manifiesto `noise_sh` no lo lista como objeto directo porque el manifest usa `noise/uniform`; el sample & hold se compone en el patch.
- `mix/mix 2`: tiene dos `obj.normal` con id idem (`mix 2`); el manifiesto `attenuverter` usa el de k-rate (inlets `bus_in`, `in1`, `in2`; params `gain1`, `gain2`). El mapeo `out2 -> bus_in` es intencionado para el multiple dual.
- `math/glide`: solo tiene param `time`; el manifiesto `slew_glide` reusa `rise` como `time`; `fall` no tiene param en el `.axo`.
- `harmony/note scale`: tiene 4 inlets reales (`note`, `tonic`, `offset`, `latch`) y 1 param `b12`; el manifiesto mapea correctamente `in->note`, `in2->tonic`, `out->note`, `scale->b12`.
- `env/follower`: tiene 1 inlet (`in`), 1 outlet (`amp`), 1 attrib `time` (combo); el manifiesto mapea bien `in->in`, `out->amp`; no hay param/delay en el `.axo`.

## 4. Verificacion final realizada

- `node --test scripts/ksoloti_index.test.mjs` -> 1 suite, pasa.
- `node --test scripts/wave2_drafts.test.mjs` -> 11 tests, 0 fallos.
- `node --test scripts/ksoloti_index.test.mjs scripts/wave2_drafts.test.mjs` -> 12 tests, 0 fallos.
- Los 5 manifests `specs/wave2/*.module.json` validan contra `scripts/lib/validateModuleSpec.mjs` (contrato `module.schema.json`).
- `scripts/parse_test.mjs` (inline fixture noise) confirma extraccion de inlets/outlets/params/attribs.
- `specs/ksoloti/ksoloti_index.json` contiene los 5 objetos objetivo con sus puertos/params verificados directamente en los `.axo` de `axoloti-factory`.
