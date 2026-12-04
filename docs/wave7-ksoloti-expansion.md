# Oleada 7 · Expansión Ksoloti Portable

> Borradores en `specs/wave7/*.module.json`; test en `scripts/wave7_drafts.test.mjs`.
> Verificación contra `specs/ksoloti/ksoloti_index.json` (659 entradas: `axoloti-factory`, `ksoloti-objects`, `axoloti-contrib`).
> Los cinco módulos son `export.profile = "portable"` y se apoyan solo en objetos `.axo` indexados.

---

## 1. Hallazgo previo: qué existe realmente en el índice

El encargo pedía partir de `osc/brds/*`, `edrum/*` y `stomps/*`. **Ninguna de esas tres carpetas existe en el índice**: recorriendo `sourcePath` de las 659 entradas aparecen 52 directorios (`math`, `logic`, `osc`, `env`, `spat`, `rand`, `dist`, `stomps` no está, `brds` tampoco, `edrum` tampoco). Las búsquedas por nombre (`brds`, `edrum`, `bd1`, `stomp`, `overdrive`, `wavetable`, `vosim`, `struckbell`, `csaw`) devuelven cero entradas.

Consecuencia: no se puede declarar `export.axoloti.object` de un objeto no indexado sin romper la verificación real. Cada manifiesto usa el objeto indexado más cercano y el documento tabula la variante pedida, su estado y el equivalente real disponible.

| Variante pedida | Estado en el índice | Equivalente indexado usado |
|---|---|---|
| `osc/brds/csaw` y demás `osc/brds/*` | No indexado | `osc/sine harmonics` (primario); alternativas en §4.1 |
| `edrum/bd1` y `edrum/*` | No indexado | `osc/sine` (cuerpo) + `env/adsr m`, `env/d lin m`, `gain/vca`, `dist/soft` |
| `stomps/overdrive` y `stomps/*` | No indexado | `dist/soft` (saturación) + `math/*c`, `mix/mix 1` |
| `spat/pan`, `spat/pan m` | Indexado | `spat/pan m` |
| `rand/uniform f` | Indexado, pero sin puertos en el índice | `rand/uniform f trig` (con `trig` y `rand`) |

Nota: `rand/uniform f`, `rand/pink` y `rand/pink oct` aparecen con inlets/outlets vacíos en el índice (el parser no extrae sus puertos de audio-rate); por eso `rand_cv` usa `rand/uniform f trig`, cuya superficie sí está verificada.

---

## 2. Resumen del pack

| Módulo | Familia | HP | Objeto primario | `.axo` real | Params mapeados |
|---|---|---|---|---|---|
| `macro_osc` | osc | 10 | `osc/sine harmonics` | `osc/sine harmonics.axo` | `sub`, `fund`, `h2..h7` → `sub`, `fundamental`, `2nd..7th` |
| `edrum_kick` | osc | 8 | `osc/sine` | `osc/sine.axo` | `tune` → `pitch` |
| `pan_cv` | utility | 6 | `spat/pan m` | `spat/pan m.axo` | — |
| `stomp_drive` | fx | 6 | `dist/soft` | `dist/soft.axo` | — |
| `rand_cv` | utility | 6 | `rand/uniform f trig` | `rand/uniform f trig.axo` | — |

### 2.1 Superficie real de los objetos primarios

| Objeto | Inlets | Outlets | Parámetros |
|---|---|---|---|
| `osc/sine harmonics` | `pitch`, `sub`, `fund`, `2nd`, `3rd`, `4th`, `5th`, `6th`, `7th` (frac32) | `out` (frac32buffer.bipolar) | `sub`, `fundamental`, `2nd`, `3rd`, `4th`, `5th`, `6th`, `7th` |
| `osc/sine` | `pitch` (frac32.bipolar), `freq`, `phase` (frac32buffer) | `wave` (frac32buffer.bipolar) | `pitch` |
| `spat/pan m` | `i1` (frac32), `c` (frac32) | `left`, `right` (frac32) | — |
| `dist/soft` | `in` (frac32) | `out` (frac32.bipolar) | — |
| `rand/uniform f trig` | `trig` (bool32.rising) | `rand` (frac32.bipolar) | — |

---

## 3. Fichas por módulo

### 3.1 `macro_osc` — 10 HP, osc

Oscilador aditivo de 7 parciales + sub. Es el `osc/*` con más superficie del índice (9 inlets y 8 parámetros), lo que lo convierte en el banco macro más rico verificable sin `brds/`.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `pitch_cv` | in | cv | `osc/sine harmonics` | `pitch` |
| `sub_cv` | in | cv | `osc/sine harmonics` | `sub` |
| `out` | out | audio | `osc/sine harmonics` | `out` |

| Param | Rango | Default | Mapeo |
|---|---|---|---|
| `sub` | 0–1 | 0.3 | `sub` |
| `fund` | 0–1 | 0.8 | `fundamental` |
| `h2` | 0–1 | 0.2 | `2nd` |
| `h3` | 0–1 | 0.15 | `3rd` |
| `h4` | 0–1 | 0.1 | `4th` |
| `h5` | 0–1 | 0.05 | `5th` |
| `h6` | 0–1 | 0.03 | `6th` |
| `h7` | 0–1 | 0.02 | `7th` |

El `pitch` no es parámetro del `.axo` (es inlet): la afinación gruesa y el CV entran por `osc/sine harmonics.pitch` con `math/+` si se necesita suma de CV y offset.

### 3.2 `edrum_kick` — 8 HP, osc

Cuerpo de bombo a partir de `osc/sine`; la envolvente y la caída de tono viven en objetos compañeros indexados.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `pitch_cv` | in | cv | `osc/sine` | `pitch` |
| `out` | out | audio | `osc/sine` | `wave` |
| `trigger` | in | trig | `env/adsr m` | `gate` |

| Param | Rango | Default | Mapeo |
|---|---|---|---|
| `tune` | 0–1 | 0.35 | `pitch` |
| `decay` | 0–1 | 0.3 | `env/d lin m.d` / `env/adsr m.d` |
| `punch` | 0–1 | 0.5 | profundidad del pitch drop |
| `drive` | 0–1 | 0.2 | `dist/soft` |

**Cadena portable verificada:**

```
TRIG ─► env/adsr m.gate ──► env ──► gain/vca.a        (amplitud)
     └► env/d lin m.trig ──► env ──► math/+ ──► osc/sine.pitch   (caída de tono)
osc/sine.wave ──► gain/vca.v ──► gain/vca.o ──► dist/soft.in ──► OUT
```

`gain/vca` tiene inlets `v` (buffer) y `a` (buffer) y outlet `o`; `env/adsr m` expone `gate`, `a`, `d`, `s`, `r` y params `a`, `d`, `s`, `r`. No hay `edrum/*` ni `bd1` indexados: este es el bombo más cercano construible con objetos reales.

### 3.3 `pan_cv` — 6 HP, utility

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `in` | in | audio | `spat/pan m` | `i1` |
| `cv` | in | cv | `spat/pan m` | `c` |
| `left` | out | audio | `spat/pan m` | `left` |
| `right` | out | audio | `spat/pan m` | `right` |

| Param | Rango | Default | Función |
|---|---|---|---|
| `pan` | 0–1 | 0.5 | Posición manual; se inyecta en `c` con `ctrl/dial p` |

`spat/pan m` es `frac32` (control-rate, un bloque de 16 muestras), no `frac32buffer`: para paneo de audio a resolución de muestra hay que usar el `mix/xfade` de Oleada 6 o un `.axo` propio. La variante `spat/pan` (indexada) tiene la posición como parámetro `c` (`frac32.s.map.ratio`) y no admite CV; sirve para paneo fijo.

### 3.4 `stomp_drive` — 6 HP, fx

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `in` | in | audio | `dist/soft` | `in` |
| `out` | out | audio | `dist/soft` | `out` |

| Param | Rango | Default | Función |
|---|---|---|---|
| `drive` | 0–1 | 0.5 | Ganancia previa con `math/*c.amp` |
| `tone` | 0–1 | 0.5 | Filtro posterior (`filter/*`, fuera del `portMap`) |
| `level` | 0–1 | 0.8 | `mix/mix 1.gain1` a la salida |

**Cadena portable:** `IN → math/*c (drive) → dist/soft → mix/mix 1 (level) → OUT`. `math/*c` y `mix/mix 1` están indexados (`math/STARc.axo`, `mix/mix 1.axo`) y aportan el parámetro `amp` y `gain1` respectivamente. No hay `stomps/overdrive` en el índice; `dist/soft` es la saturación stock disponible, con `dist/inf` como alternativa más agresiva.

### 3.5 `rand_cv` — 6 HP, utility

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `clock` | in | trig | `rand/uniform f trig` | `trig` |
| `out` | out | cv | `rand/uniform f trig` | `rand` |

| Param | Rango | Default | Función |
|---|---|---|---|
| `range` | 0–1 | 1 | Escala con `math/*c.amp` |
| `slew` | 0–1 | 0 | `dist/slew.slew` para suavizar el escalón |

Cada flanco de `clock` genera un valor bipolar nuevo en `rand` (`frac32.bipolar`), listo para `math_ops`, `quantizer` o un filtro. Alternativas indexadas: `rand/uniform i` (`trig` → `v` int32, param `max`), `rand/pink` y `rand/pink oct` (ruido rosa continuo, sin puertos extraídos en el índice).

---

## 4. Variantes y equivalentes reales

### 4.1 Familia `osc/*` indexada

| Objeto | Puertos | Params | Uso como variante |
|---|---|---|---|
| `osc/sine harmonics` | `pitch`, `sub`, `fund`, `2nd..7th` → `out` | 8 | Primario de `macro_osc` (aditivo) |
| `osc/supersaw` | `pitch`, `detune` → `wave` | `pitch`, `detune` | Equivalente más cercano a `brds/csaw` (saw apilada con detune) |
| `osc/saw`, `osc/saw sync`, `osc/saw medium`, `osc/saw cheap` | `pitch` (+`sync`) → `wave` | `pitch` | Saws simples y sync |
| `osc/dual_sine` | `pitch`, `fm` → `0`, `90` | `pitch` | Equivalente a `brds/fm` (FM de dos fases) |
| `osc/quad_sine` | `pitch`, `fm` → `0`, `90`, `180`, `270` | `pitch` | FM cuádruple |
| `osc/sin_pm_pr_b`, `osc/sin_pm_s_b` | `pitch`, `phase`, (`reset` o `sync`) → `out` | `pitch` | Phase modulation / sync |
| `osc/pwm` | `pitch`, `pw` → `wave` | `pitch` | PWM |
| `osc/supersquare` | `pitch` → `wave` | `pitch` | Square apilada |
| `osc/square`, `osc/square sync`, `osc/square medium`, `osc/square cheap` | `pitch` (+`sync`) → `wave` | `pitch` | Squares |
| `osc/tri`, `osc/tri cheap` | `pitch` → `wave` | `pitch` | Triángulos |
| `osc/sine` | `pitch`, `freq`, `phase` → `wave` | `pitch` | Primario de `edrum_kick` |
| `osc/sine lin` | `freq`, `phase` → `wave` | `freq` | Seno con fase lineal |
| `osc/phasor`, `osc/phasor lin`, `osc/phasor compl` | `pitch`/`freq` → `phasor*` | `pitch`/`freq` | Base para wavetable propia |

Variantes `brds` pedidas y su estado:

| Variante | Estado | Equivalente |
|---|---|---|
| `csaw` | No indexada | `osc/supersaw` + `osc/saw` |
| `fm` | No indexada | `osc/dual_sine` / `osc/quad_sine` (`fm` inlet) |
| `struckbell` | No indexada | `osc/sine harmonics` (solo parciales armónicos; no hay banco modal/inarmónico) |
| `vosim` | No indexada | `osc/sine harmonics` como banco de formantes |
| `wavetable` | No indexada | No hay `osc/wavetable`; `table/*` del índice solo contiene `table/crossover_c_t`, `table/crossover_hard_t` y `table/crossover_p_t` |

### 4.2 Familia `env/*` indexada (para `edrum_kick`)

| Objeto | Inlets | Outlet | Params |
|---|---|---|---|
| `env/adsr m` | `gate`, `a`, `d`, `s`, `r` | `env` | `a`, `d`, `s`, `r` |
| `env/adsr` | `gate` | `env` | `a`, `s` |
| `env/adsr m loop`, `env/adsr loop` | `gate`, `loop` (+ `a..r`) | `env` | `a..r` |
| `env/d lin m` | `trig`, `d` | `env` | `d` |
| `env/d lin`, `env/d m`, `env/d` | `trig` (+ `d`) | `env` | `d` |
| `env/ahd m`, `env/ahd lin m` | `gate` (+ `a`, `d`) | `env` | `a`, `d` |
| `env/line 2 m`, `env/line 3 m` | `trig`, `tA..tC` | `out`, `phase` | `v0..v3`, `tA..tC` |

`gain/vca` (`gain/vca.axo`) cierra el VCA: inlets `v`, `a`; outlet `o`.

### 4.3 Familias `spat/*`, `rand/*` y `dist/*` indexadas

| Objeto | Superficie | Nota |
|---|---|---|
| `spat/pan m` | `i1`, `c` → `left`, `right` | Posición por CV (primario de `pan_cv`) |
| `spat/pan` | `i1` → `left`, `right`, param `c` | Posición fija |
| `rand/uniform f trig` | `trig` → `rand` | Aleatorio bipolar por flanco |
| `rand/uniform i` | `trig` → `v` (int32), param `max` | Aleatorio entero |
| `rand/uniform f`, `rand/pink`, `rand/pink oct` | Sin puertos en el índice | No verificables por `portMap` |
| `dist/soft` | `in` → `out` | Saturación suave (primario de `stomp_drive`) |
| `dist/inf` | `in` → `out` | Recorte duro |
| `dist/slew` | `in` → `out`, param `slew` | Suavizado para `rand_cv` |
| `dist/schmitttrigger` | `in` → `out`, param `hysteresis` | Disparador con histéresis |

---

## 5. Notas de uso

1. **`macro_osc` como banco aditivo.** Los 8 parámetros son amplitudes: subir `h2..h7` acerca el timbre a diente; apagar todo menos `fund` y `h2` produce un seno con octava. La entrada `sub_cv` permite modular la mezcla de sub sin tocar los parciales.
2. **`macro_osc` y `brds`.** Si en el futuro se añade `brds` al índice, el reemplazo natural es `osc/brds/csaw` para el primario y `brds/fm` para la variante FM; el manifiesto solo necesitaría cambiar `export.axoloti.object` y el `paramMap` si cambian los nombres de parámetros.
3. **`edrum_kick` sin `edrum/`.** La calidad del bombo depende del pitch drop (`punch`) y de la envolvente de amplitud (`decay`). Con `env/d lin m` para el tono y `env/adsr m` para la amplitud se obtiene el clásico "sine con caída"; `dist/soft` añade armónicos para que se oiga en sistemas pequeños.
4. **`pan_cv` es control-rate.** `spat/pan m` procesa `frac32`, no `frac32buffer`: el paneo se actualiza cada bloque de 16 muestras (3 kHz a 48 kHz). Para paneo de audio mórbido y rápido, usar `mix/xfade` por canal o un `.axo` propio.
5. **`stomp_drive` es una cadena, no un `.axo`.** `dist/soft` aporta la curva; el `drive` real es la ganancia previa (`math/*c.amp`). Sin esa ganancia el pedal suena limpio: el manifiesto documenta la cadena, no la inventa en el objeto.
6. **`rand_cv` y relojes lentos.** Con `clock` a 1–4 Hz y `slew` alto se obtiene una fuente de deriva tipo "random walk"; con `clock` a audio-rate y `slew` 0, ruido muestreado. `rand/uniform f trig` no tiene reset: para reenganchar la secuencia, reiniciar el reloj que lo alimenta.
7. **Presupuesto.** Ningún objeto de esta oleada reserva buffers: el estado es un puñado de frac32/int32 por instancia. `osc/sine harmonics` mantiene la fase y 8 amplitudes; `spat/pan m` dos coeficientes; `rand/uniform f trig` un LCG. Todo cabe en SRAM sin tocar SDRAM.

---

## 6. Verificación

Ejecución:

```
node --test scripts/wave7_drafts.test.mjs
```

Resultado: **20 tests, 20 pass, 0 fail** (5 manifiestos × 4 comprobaciones: reglas de fichero, esquema JSON + `validateModuleSpec`, identidad/familia/HP/perfil, y cruce `.axo`/`portMap`/`paramMap` contra `ksoloti_index.json`).

- Manifiestos: 32–50 líneas, LF puro y sin BOM; test: 146 líneas, LF puro y sin BOM.
- `validateModuleSpec` se usa por valor de retorno (la firma devuelve el array de errores; no acepta callback).
- El cruce del índice normaliza los ids escapados en HTML (`&gt;` → `>`), igual que en Oleada 6.

Estado de la suite global (`node --test scripts/*.test.mjs`): **212 tests, 212 pass, 0 fail**. El fallo que arrastraba la suite era el importador `scripts/import_axp_spike.mjs` (281 líneas frente al límite de 200): se dividió en `scripts/import_axp_spike.mjs` (57 líneas: tabla de módulos, `buildModuleIndex`, `toAbdmod` y re-exports) y `scripts/import_axp_helpers.mjs` (193 líneas: parser XML, `KERNEL_MAP`, `resolveModuleId` y `parseAxp`), conservando su API pública (`parseAxp`, `toAbdmod`, `buildModuleIndex`, `resolveModuleId`, `KERNEL_MAP`) y sus 4 tests.

---

*Fin de la expansión portable de Oleada 7.*
