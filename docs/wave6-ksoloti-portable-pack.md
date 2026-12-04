# Oleada 6 · Ksoloti Portable & Fontanería Matemática CV

> Borradores de manifiesto en `specs/wave6/*.module.json`; test de validación en `scripts/wave6_drafts.test.mjs`.
> Fuente de verdad de los objetos: `specs/ksoloti/ksoloti_index.json` (659 entradas indexadas de `axoloti-factory`, `ksoloti-objects` y `axoloti-contrib`).
> Los seis módulos son `export.profile = "portable"` y se resuelven con objetos `.axo` stock, sin código propio ni buffers.

---

## 1. Resumen del pack

| Módulo | Familia | HP | Objeto primario | `.axo` real | Params mapeados |
|---|---|---|---|---|---|
| `math_ops` | utility | 4 | `math/*` | `math/STAR.axo` | — |
| `comparator_logic` | utility | 4 | `math/>` | `math/GT.axo` | — |
| `clock_divider` | sequencer | 6 | `logic/counter` | `logic/counter.axo` | — |
| `step_seq_16` | sequencer | 12 | `sel/sel fp 16` | `sel/sel fp 16.axo` | `step1..step16` → `b0..b15` |
| `crossfader` | utility | 6 | `mix/xfade` | `mix/xfade.axo` | — |
| `rectifier` | fx | 4 | `dist/rectifier` | `dist/rectifier.axo` | — |

Todos usan `defaultSkin: industrial` y `schemaVersion: 1.0`. Ningún manifiesto declara `ui`: el Auto-Faceplate pinta el panel en memoria (docs/09 §9.2).

### 1.1 Superficie real de los objetos usados

| Objeto | Archivo | Inlets | Outlets | Parámetros |
|---|---|---|---|---|
| `math/*` | `math/STAR.axo` | `a`, `b` (frac32) | `result` (frac32) | — |
| `math/+` | `math/PLUS.axo` | `in1`, `in2` | `out` | — |
| `math/-` | `math/MINUS.axo` | `in1`, `in2` | `out` | — |
| `math/inv` | `math/inv.axo` | `in` | `out` | — |
| `math/reciprocal` | `math/reciprocal.axo` | `in` | `out` | — |
| `math/abs` | `math/abs.axo` | `in` | `out` | — |
| `math/max` | `math/max.axo` | `in1`, `in2` | `out` | — |
| `math/>` | `math/GT.axo` | `in1`, `in2` | `out` | — |
| `logic/and 2` | `logic/and 2.axo` | `i1`, `i2` (bool32) | `o` (bool32) | — |
| `logic/xor 2` | `logic/xor 2.axo` | `i1`, `i2` (bool32) | `o` (bool32) | — |
| `logic/flipflop` | `logic/flipflop.axo` | `set`, `reset` (bool32.rising) | `o` | — |
| `logic/flipflop toggle` | `logic/flipflop toggle.axo` | `trig`, `set`, `reset` | `o` | — |
| `logic/latch` | `logic/latch.axo` | `i` (frac32), `trig` (bool32.rising) | `o` (frac32) | — |
| `logic/counter` | `logic/counter.axo` | `trig`, `r` (bool32.rising) | `o` (int32), `c` (bool32.pulse) | `maximum` (int32) |
| `sel/sel fp 16` | `sel/sel fp 16.axo` | `in` (int32), `def` (frac32) | `chain` (int32), `o` (frac32.positive) | `b0`…`b15` (frac32.u.mapvsl) |
| `mix/xfade` | `mix/xfade.axo` | `i1`, `i2` (frac32), `c` (frac32.positive) | `o` (frac32) | — |
| `dist/rectifier` | `dist/rectifier.axo` | `in` (frac32buffer) | `out` (frac32buffer.bipolar) | — |
| `dist/rectifier full` | `dist/rectifier full.axo` | `in` (frac32buffer) | `out` (frac32buffer.bipolar) | — |

### 1.2 Aviso: ids escapados en el índice

El indexador guarda algunos ids con entidades HTML: el objeto `math/GT.axo` aparece como `&gt;`, y `math/LT.axo` como `&lt;`. Los manifiestos usan el nombre legible (`math/>`, `math/<`) y el test normaliza el índice (`&lt;` → `<`, `&gt;` → `>`, `&amp;` → `&`) antes de comparar. No se modifica el índice ni el generador.

---

## 2. Fichas por módulo

### 2.1 `math_ops` — 4 HP, utility

Fontanería aritmética bipolar. Ocho salidas simultáneas para encadenar patches matemáticos sin repetir módulos.

| Puerto | Dirección | Tipo | Objeto que lo realiza | Puerto `.axo` |
|---|---|---|---|---|
| `a` | in | cv | `math/*` | `a` |
| `b` | in | cv | `math/*` | `b` |
| `mul` | out | cv | `math/*` | `result` |
| `div` | out | cv | `math/abs` → `math/max` → `math/reciprocal` → `math/*` | cadena |
| `sum` | out | cv | `math/+` | `out` |
| `diff` | out | cv | `math/-` | `out` |
| `inv_a` | out | cv | `math/inv` | `out` |
| `inv_b` | out | cv | `math/inv` | `out` |

| Param | Rango | Default | Step | Función |
|---|---|---|---|---|
| `div_floor` | 0.001–0.5 | 0.01 | 0.001 | Piso del divisor: `max(abs(B), div_floor)` antes de `reciprocal` |
| `invert_b` | 0–1 | 0 | 1 | Invierte B antes de multiplicar (0 = normal, 1 = invertido) |

`export.axoloti.portMap` se limita a lo que expone `math/STAR.axo` (`a`, `b`, `mul`); el resto de salidas son objetos compañeros de la misma librería `math/`. `paramMap` se omite porque `STAR.axo` no tiene parámetros: `div_floor` e `invert_b` se cablean en el patch portable con `math/max` y `math/inv`.

**División protegida (receta portable):**

```
A ──────────────► a ─┐
                     ├─ math/* ─► div
B ─► math/abs ─► math/max(in1=abs(B), in2=div_floor) ─► math/reciprocal ─► b ┘
```

Con `B = 0` la cadena entrega `A / div_floor` en lugar de saturar o dividir por cero; `div_floor` actúa como ganancia máxima de la división.

### 2.2 `comparator_logic` — 4 HP, utility

Comparador `A > B` y derivaciones lógicas. `math/GT.axo` entrega bool32 (gate) a partir de dos señales CV.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `a` | in | cv | `math/>` | `in1` |
| `b` | in | cv | `math/>` | `in2` |
| `cmp` | out | gate | `math/>` | `out` |
| `and_out` | out | gate | `logic/and 2` | `o` |
| `xor_out` | out | gate | `logic/xor 2` | `o` |
| `q` | out | gate | `logic/flipflop` o `logic/flipflop toggle` | `o` |
| `reset` | in | trig | `logic/flipflop` | `reset` |

| Param | Rango | Default | Función |
|---|---|---|---|
| `threshold` | 0–1 | 0.5 | Nivel normalizado a `b` cuando el puerto B no está parcheado |
| `flipflop_mode` | 0–1 | 0 | 0 = `logic/flipflop` (set/reset), 1 = `logic/flipflop toggle` |

`paramMap` se omite: `GT.axo` no tiene parámetros y el modo de biestable selecciona el `.axo` compañero. `reset` se mapea al `reset` de `logic/flipflop` en la documentación, no en el `portMap`, que solo declara la superficie del objeto primario.

**Nota de uso:** para `A >= B`, el índice ofrece `math/>=` (contrib, archivo `GTE.axo`) como variante; el borrador fija `>` para mantener una sola dependencia de factory.

### 2.3 `clock_divider` — 6 HP, sequencer

División de reloj por contadores en cascada. Cada etapa es un `logic/counter` con `maximum = 1`: `o` alterna 0/1 en cada flanco (onda cuadrada /2) y `c` pulsa al desbordar, disparando la etapa siguiente.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `clock` | in | trig | `logic/counter` (etapa 1) | `trig` |
| `reset` | in | trig | `logic/counter` (todas las etapas) | `r` |
| `div2` | out | gate | `logic/counter` (etapa 1) | `o` |
| `div4` | out | gate | `logic/counter` (etapa 2, `trig` ← `c` de etapa 1) | `o` |
| `div8` | out | gate | `logic/counter` (etapa 3, `trig` ← `c` de etapa 2) | `o` |

| Param | Rango | Default | Choices | Función |
|---|---|---|---|---|
| `div` | 2–8 | 2 | `/2`, `/4`, `/8` | Profundidad de la cascada (1, 2 o 3 contadores) |

`portMap` declara `clock`→`trig`, `reset`→`r`, `div2`→`o`; `div4`/`div8` comparten la superficie del mismo objeto en instancias adicionales, por lo que no se duplican en el mapa. `paramMap` se omite porque `maximum` vale 1 en todas las etapas y `div` es profundidad de cascada, no un valor 1:1.

Reset: `r` es `bool32.rising`, así que un pulso de reset reinicia las tres etapas a la vez; el primer flanco de `clock` posterior vuelve a alinear `/2`, `/4` y `/8` en fase.

### 2.4 `step_seq_16` — 12 HP, sequencer

Secuenciador CV/Gate de 16 pasos construido con `sel/sel fp 16`, que aporta los 16 valores `b0..b15` completos, y un índice de paso de 0 a 15.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `cv` | out | cv | `sel/sel fp 16` | `o` |
| `clock` | in | trig | `logic/counter` (`maximum = 15`) | `trig` |
| `reset` | in | trig | `logic/counter` | `r` |
| `gate` | out | gate | `logic/counter` | `c` |

| Param | Rango | Default | Step | Mapeo |
|---|---|---|---|---|
| `step1` | 0–1 | 0.1 | 0.01 | `b0` |
| `step2` | 0–1 | 0.2 | 0.01 | `b1` |
| `step3` | 0–1 | 0.3 | 0.01 | `b2` |
| `step4` | 0–1 | 0.4 | 0.01 | `b3` |
| `step5` | 0–1 | 0.5 | 0.01 | `b4` |
| `step6` | 0–1 | 0.6 | 0.01 | `b5` |
| `step7` | 0–1 | 0.7 | 0.01 | `b6` |
| `step8` | 0–1 | 0.8 | 0.01 | `b7` |
| `step9` | 0–1 | 0.7 | 0.01 | `b8` |
| `step10` | 0–1 | 0.6 | 0.01 | `b9` |
| `step11` | 0–1 | 0.5 | 0.01 | `b10` |
| `step12` | 0–1 | 0.4 | 0.01 | `b11` |
| `step13` | 0–1 | 0.3 | 0.01 | `b12` |
| `step14` | 0–1 | 0.2 | 0.01 | `b13` |
| `step15` | 0–1 | 0.1 | 0.01 | `b14` |
| `step16` | 0–1 | 0 | 0.01 | `b15` |

Flujo portable:

```
logic/counter (maximum=15)         sel/sel fp 16
  trig ← CLK                        in ← counter.o (indice 0..15)
  r    ← RST                        o  → CV
  c    → GATE                       def ← 0 (valor fuera de rango)
```

`b0..b15` son `frac32.u.mapvsl`, es decir valores unipolares 0–1; por eso los pasos del manifiesto son 0–1 y no bipolares. Para escalas con negativos, restar un offset con `math_ops` (`diff` contra `math/c 1`) o usar un `math/-c` en el patch. No quedan valores libres en `sel fp 16`: una variante de 32 pasos requiere `sel/sel fp 32` (también indexado) o dos `sel fp 16` conmutados.

### 2.5 `crossfader` — 6 HP, utility

Crossfader lineal con posición manual y CV, útil tanto para audio como para CV.

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `a` | in | cv | `mix/xfade` | `i1` |
| `b` | in | cv | `mix/xfade` | `i2` |
| `cv` | in | cv | `mix/xfade` | `c` |
| `out` | out | cv | `mix/xfade` | `o` |

| Param | Rango | Default | Step | Función |
|---|---|---|---|---|
| `amount` | 0–1 | 0.5 | 0.01 | Posición manual; se inyecta en `c` con `ctrl/dial p` |

`c` es un inlet `frac32.positive`, no un parámetro del `.axo`: por eso no hay `paramMap`. Para barrido manual + CV se suma la posición con `math/+` y se recorta con `math/satp` antes de `c`; un LFO lento en `cv` produce paneo automático.

### 2.6 `rectifier` — 4 HP, fx

Rectificador de audio. `dist/rectifier` es media onda; `dist/rectifier full` es onda completa. Ambos comparten exactamente la superficie `in`/`out` (`frac32buffer` → `frac32buffer.bipolar`).

| Puerto | Dirección | Tipo | Objeto | Puerto `.axo` |
|---|---|---|---|---|
| `in` | in | audio | `dist/rectifier` | `in` |
| `out` | out | audio | `dist/rectifier` | `out` |

| Param | Rango | Default | Choices | Función |
|---|---|---|---|---|
| `mode` | 0–1 | 0 | `Half wave` (0), `Full wave` (1) | Selecciona `rectifier.axo` u `rectifier full.axo` |

No hay `paramMap`: `mode` se resuelve en tiempo de build eligiendo el `.axo` (el manifiesto declara `dist/rectifier` como primario por ser el de menor alias). En Pure Data el equivalente aproximado es `abs~` (onda completa); la media onda se obtiene con `clip~ 0 1`, fuera del alcance de estos borradores.

---

## 3. Notas de uso para patches matemáticos y experimentales

1. **Multiplicador como VCA y como anillo.** `math/*` con `a` = audio y `b` = CV funciona como VCA lineal; con dos señales de audio en `a` y `b` produce modulación en anillo (suma y diferencia) sin objeto dedicado. `math_ops.mul` ya expone ese nodo.
2. **División como compresor de rango.** `A/B` con `div_floor` bajo comprime la dinámica del numerador; subir `div_floor` limita la ganancia máxima y evita que un CV cercano a cero dispare la salida.
3. **Comparador como fuente de PWM y de gate derivado.** `A > B` con un LFO en `A` y un CV lento en `B` genera PWM; con un oscilador en `A` y `B` a 0 se obtiene un comparador de cero (onda cuadrada). Encadenar `cmp` a `logic/xor 2` con otra fuente de gate da división lógica y patrones de fase.
4. **Biestable como /2 y como memoria de estado.** `logic/flipflop` con `set`/`reset` retiene un evento hasta el siguiente reset; `logic/flipflop toggle` con `trig` divide por 2 un pulso. `logic/latch` hace lo mismo con CV (sample & hold por flanco) sin necesitar `dist/samplehold`.
5. **Divisor de reloj en cascada.** Con `clock_divider` y `div = 8`, los tres contadores corren en paralelo y comparten reset, lo que mantiene la relación de fase aunque el reloj cambie de tempo. Alimentar `div4`/`div8` a `step_seq_16.clock` produce secuencias a media y cuarta velocidad sin cambiar el reloj maestro.
6. **Secuenciador como fuente de CV por pasos.** `step_seq_16` sirve tanto para pitch (cuantizando después con `harmony/note scale`, ya usado por `quantizer`) como para modular un filtro. `gate` sale de `counter.c` y es un pulso de un bloque de control (16 muestras) por paso: suficiente para `adsr`/`logic/flipflop`, no para disparar un `samplehold` que espere un flanco más largo.
7. **Crossfader para audio y CV.** `mix/xfade` no distingue tipo de señal; el mismo módulo sirve para mezclar dos osciladores, para morfar entre dos filtros o para barrido de parámetros. `c` es positivo: invertir el sentido del barrido requiere intercambiar `a` y `b`.
8. **Rectificador como multiplicador de octava.** La onda completa duplica la frecuencia percibida de una senoidal o triangular y añade un salto de octava; la media onda conserva la fundamental y añade DC, útil antes de un `dist/soft` o de un `math/*` como modulador unipolar. Encadenar `rectifier` → `math_ops.div` con un CV de envolvente genera distorsión dependiente de nivel.
9. **Todo es k-rate en los lazos de control.** Los objetos stock de `math/`, `logic/` y `sel/` corren al rate de control de Axoloti/Ksoloti (`BUFSIZE = 16`, 3 kHz a 48 kHz). Los lazos de retroalimentación matemática deben tener al menos un bloque de retardo; para audio, los objetos `frac32buffer` (`math/*` overload buffer, `mix/xfade` buffer, `dist/rectifier`) procesan muestra a muestra.
10. **Presupuesto de memoria.** Ningún objeto de este pack reserva buffers: el estado es un puñado de enteros/frac32 por instancia (el contador guarda un índice y un flag; el selector guarda 16 valores de parámetro). No hay uso de SDRAM ni asignaciones en el audio thread.

---

## 4. Contrato y verificación

- Esquema: `specs/schema/module.schema.json` (draft-07). Los seis manifiestos declaran `schemaVersion: "1.0"`, `id` en `^[a-z][a-z0-9_]*$`, `metadata` con `name`/`family`/`version`/`rack.hp`, `params`, `ports`, `telemetry` y `export`.
- Validador semántico del repo: `scripts/lib/validateModuleSpec.mjs` (`validateModuleSpec`), el mismo que usan las oleadas 2–5.
- Cruce Ksoloti: `scripts/wave6_drafts.test.mjs` resuelve cada `export.axoloti.object` contra `sourcePath` del índice (directorio + id desescapado), comprueba que cada valor de `portMap` exista como inlet/outlet del `.axo` y respete la dirección del puerto del manifiesto, y que cada valor de `paramMap` exista como parámetro real.
- Reglas de fichero: LF puro, sin BOM y menos de 200 líneas por manifiesto y por test.

Ejecución:

```
node --test scripts/wave6_drafts.test.mjs
```

Resultado: **25 tests, 25 pass, 0 fail** (6 manifiestos × 4 comprobaciones: fichero, esquema + contrato, identidad/familia/HP/perfil, y superficie `.axo`/`portMap`/`paramMap`; más una prueba negativa que muta `step_seq_16` para confirmar que el test rechaza un `.axo` inexistente, un puerto o parámetro `.axo` inválido, una dirección de puerto contraria, una familia fuera del enum, una propiedad no permitida y una clave de `paramMap` inexistente).

### 4.1 Cobertura de mapeo declarada

| Módulo | Puertos mapeados | Puertos realizados por objetos compañeros | Params mapeados |
|---|---|---|---|
| `math_ops` | `a`, `b`, `mul` | `div`, `sum`, `diff`, `inv_a`, `inv_b` | — |
| `comparator_logic` | `a`, `b`, `cmp` | `and_out`, `xor_out`, `q`, `reset` | — |
| `clock_divider` | `clock`, `reset`, `div2` | `div4`, `div8` (instancias en cascada) | — |
| `step_seq_16` | `cv` | `clock`, `reset`, `gate` (`logic/counter`) | `step1..step16` |
| `crossfader` | `a`, `b`, `cv`, `out` | — | — |
| `rectifier` | `in`, `out` | modo full wave (`dist/rectifier full`) | — |

Los puertos no incluidos en `portMap` no quedan huérfanos: cada uno tiene su objeto y puerto `.axo` documentado en las fichas de la sección 2 y en la tabla 1.1.

---

*Fin del pack portable de Oleada 6.*
