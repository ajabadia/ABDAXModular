# 02 · El formato Axoloti, medido

Referencia técnica de lo que hay que emitir para que un patch abra en Ksoloti y suene en la placa.
Todo lo de aquí está sacado del código del patcher y de los 3.168 objetos descargados, no de la
documentación.

Leyenda: `[V]` verificado en código o en ficheros reales · `[I]` inferencia, pendiente de confirmar.

---

## 2.1 El patch: `.axp`

XML plano, raíz `<patch-1.0>`. El formato de referencia es el que **escribe Ksoloti 1.1.0**:
los cables van con `<source obj=".." outlet=".."/>` y `<dest obj=".." inlet=".."/>`.
Extracto literal de un patch de la factory
(`axoloti-factory/patches/demos/sensors/makefruit.axp`, cabecera `appVersion="1.1.0"`):

```xml
<patch-1.0 appVersion="1.1.0">
   <obj type="gpio/in/digital" uuid="f59f139e8da912742832dc541157f20f30b7ac1b" name="digitalRead_1" x="20" y="140">
      <params/>
      <attribs>
         <combo attributeName="pad" selection="PB1"/>
         <combo attributeName="mode" selection="hi-z"/>
      </attribs>
   </obj>
   <obj type="timer/delayedpulseduration" uuid="3b7bf0a7b7f89fad06a734667f48de051deb5c78" name="delayedpulseduration_1" x="294" y="140">
      <params>
         <frac32.s.map name="delay" value="-64.0"/>
         <frac32.s.map name="pulselength" value="63.0"/>
      </params>
      <attribs/>
   </obj>
   <nets>
      <net>
         <source obj="stringi1" outlet="out"/>
         <dest obj="play_1" inlet="filename"/>
      </net>
      <net>
         <source obj="+c1" outlet="out"/>
         <dest obj="stringi1" inlet="index"/>
      </net>
   </nets>
</patch-1.0>
```

Reglas `[V]` (contrastadas contra los 73 `.axp` de `axoloti-factory/patches`, cabeceras
`appVersion` de 1.0.8 a 1.1.0; **los 73 usan `obj`/`outlet` y 0 usan el atributo `name`**):

- `type` es la **ruta del objeto** en la librería (`osc/brds/saw`, `filter/vcf`, `gain/vca`,
  `audio/out stereo`), con `/` y espacios incluidos; no es el nombre del fichero ni un `id` suelto.
- `name` es el nombre de la **instancia** dentro del patch. Único.
- `x` / `y` son píxeles del lienzo. Solo afectan a la estética; no hay rejilla obligatoria.
- Los cables referencian **instancia + nombre de puerto declarado en el `.axo`**:
  `<source obj="<instancia>" outlet="<puerto>"/>` y `<dest obj="<instancia>" inlet="<puerto>"/>`,
  con el puerto tal cual (`pitch`, `wave`, `in1`, `left`, `gate`…).
- Una fuente con varios destinos se agrupa en **un solo `<net>`** con varios `<dest>`
  (`*c_1.out` → `out_1.left` y `out_1.right` comparten net en `demos/aliasing/saw oscillator.axp`).
- `value` de un parámetro es decimal, en las unidades del tipo (`63.0`, `-64.0`), y el elemento es
  el **tipo del parámetro**: `<frac32.s.map name="pitch" value="-12.0"/>`, no un `<param>` genérico.
- `uuid` / `sha` aparecen en los ficheros de la factory pero **no son obligatorios**: el patcher
  pone `sha` a `null` al cargar y no exige `uuid` (ver §2.2).
- `<settings>` (subpatchmode, MidiChannel, NPresets, NModulationSources, Author…), `<notes>` y
  `<comment>` son opcionales: un patch sin ellos abre igual (`sub2.axp` es literalmente `<nets/>`
  + `<settings/>`).

> **Formato legado (no emitirlo):** `<source name="sub1 outlet1"/>` y `<dest name="scopeS1 in"/>`,
> con el nombre compuesto `"<instancia> <inlet|outlet><n>"` en un solo atributo, es el formato de
> Axoloti antiguo (`axoloti-master/archive/subpatch/subber.axp`). Ksoloti 1.1.0 **no lo escribe**:
> ninguno de los patches de la factory lo usa, y al abrir y guardar un patch lo reescribe como
> `obj`/`outlet`. Que el loader todavía acepte el atributo `name` por compatibilidad es una
> inferencia `[I]`, no una garantía. El emisor de `ABDAXModular`
> (`scripts/export/emitAxp.mjs`) emite siempre `obj`/`outlet`: no revertirlo al formato de nombre
> compuesto.

**Emitir un `.axp` es la parte fácil:** XML plano, sin compilar C.

---

## 2.2 El objeto: `.axo`

XML con raíz `<objdefs>`. Ejemplo completo y real de la librería factory
(`objects/osc/sine lin.axo`, 1.067 bytes):

```xml
<objdefs>
   <obj.normal id="sine lin" uuid="6a4458d5…" sha="3a570350…">
      <sDescription>sine wave oscillator
linear frequency input (goes all the way to 0)</sDescription>
      <author>Johannes Taelman</author>
      <license>BSD</license>
      <helpPatch>osc.axh</helpPatch>
      <inlets>
         <frac32.bipolar      name="freq"  description="frequency"/>
         <frac32buffer.bipolar name="phase" description="phase"/>
      </inlets>
      <outlets>
         <frac32buffer.bipolar name="wave" description="sine wave" noLabel="true"/>
      </outlets>
      <displays/>
      <params>
         <frac32.u.map.freq name="freq" noLabel="true"/>
      </params>
      <attribs/>
      <code.declaration><![CDATA[uint32_t Phase; ]]></code.declaration>
      <code.init><![CDATA[Phase = 0;]]></code.init>
      <code.srate><![CDATA[Phase += (param_freq + inlet_freq)<<4;
int32_t r;
int32_t p2 = Phase + (inlet_phase<<4);
SINE2TINTERP(p2,r)
outlet_wave = (r>>4);
]]></code.srate>
   </obj.normal>
</objdefs>
```

### Hallazgo importante para un generador

`sha` está marcado `@Deprecated` y **se pone a `null` al cargar y al guardar**; `uuid` es
`required = false`. `AxoObjectAbstract.java:50-55,75-87` `[V]`.

Es decir: **un `.axo` escrito a mano sin `uuid` ni `sha` es legal**. Solo `id` es obligatorio.
Eso elimina la duda más grande del exportador: no hay que calcular ningún hash.

### Elementos

| Elemento | Obligatorio | Notas |
|---|---|---|
| `obj.normal` | sí | Es el tipo. En factory hay 683 `obj.normal`, 1 `obj.comment`, 1 `obj.hyperlink` `[V]` |
| `id` | sí | Es la clave de búsqueda del patcher (`GetAxoObjectFromName`) `[V]`. Por convención = nombre del fichero sin `.axo` |
| `sDescription` | no | Texto del Object Finder |
| `author`, `license`, `helpPatch` | no | `helpPatch` apunta a un `.axh` (patch de ayuda que se abre con F1) |
| `inlets`, `outlets` | no | Listas de puertos |
| `displays` | no | Widgets de solo lectura dentro del objeto |
| `params` | no | Knobs editables |
| `attribs` | no | Metadatos de edición (combo, text, file…) |
| `code.*` | según objeto | El C del módulo |

### Secciones de código `[V]`

Contadas sobre los 518 objetos de factory:

| Sección | Veces | Cuándo corre |
|---|---|---|
| `code.krate` | 543 | Una vez por bloque (16 muestras) |
| `code.declaration` | 308 | Declaraciones globales del objeto |
| `code.init` | 299 | Una vez al arrancar el patch |
| `code.srate` | 161 | Por muestra, dentro del bucle del bloque |
| `code.midihandler` | 24 | Al recibir MIDI |
| `code.dispose` | 16 | Al descargar el patch |

Un objeto puede tener `krate` **y** `srate`; si solo tiene `krate`, se le llama una vez y él recorre
el buffer (`for(i=0;i<BUFSIZE;i++)`). Es el patrón de la mayoría de objetos de efectos.

### Acceso a puertos y parámetros `[V]`

| Contexto | Inlet | Outlet | Parámetro |
|---|---|---|---|
| `krate` | `inlet_x` (escalar) | `outlet_x` (array de `BUFSIZE`) | `%x%` (macro entera) |
| `srate` | `inlet_x` | `outlet_x` | `param_x` |

Ejemplo real (`vocoder 24.axo`, `code.init`): `__USAT(%reso%,27)`.

También se puede leer un parámetro como `attr_x` cuando se declara en `attribs`.

### Tipos de puerto (frecuencia real en factory) `[V]`

| Inlets (12 tipos) | | Outlets (11 tipos) | |
|---|---|---|---|
| `frac32` | 430 | `frac32buffer` | 207 |
| `frac32buffer` | 366 | `frac32` | 161 |
| `int32` | 179 | `bool32` | 155 |
| `bool32` | 166 | `int32` | 149 |
| `frac32.bipolar` | 140 | `frac32buffer.bipolar` | 74 |
| `bool32.rising` | 121 | `frac32.positive` | 54 |
| `int32.positive` | 67 | `bool32.pulse` | 28 |
| `charptr32` | 42 | `int32.positive` | 25 |
| `frac32.positive` | 42 | `frac32buffer.positive` | 19 |
| `bool32.risingfalling` | 13 | `frac32.bipolar` | 19 |
| `frac32buffer.bipolar` | 7 | `charptr32` | 10 |
| `frac32buffer.positive` | 5 | | |

El sufijo (`bipolar`, `positive`, `rising`…) es **semántica para el usuario y para el cableado**:
el patcher tiñe el cable y avisa si conectas bipolar a positivo. El tipo base (`frac32`, `int32`,
`bool32`, `frac32buffer`) es lo que determina la representación en C.

### Parámetros: 30 tipos de widget `[V]`

Los más usados, de 518 objetos factory:

| Tipo | Veces | Para qué |
|---|---|---|
| `frac32.u.map` | 284 | Knob unipolar 0..64 `[I]` |
| `frac32.u.map.gain` | 74 | Ganancia con respuesta perceptual |
| `frac32.s.map.pitch` | 73 | Tono en semitonos (2^21 por semitono) |
| `frac32.u.map.squaregain` | 72 | Ganancia al cuadrado |
| `frac32.s.mapvsl` | 64 | Bipolar / lineal |
| `frac32.u.mapvsl` | 48 | Unipolar / lineal |
| `int32.mini` | 48 | Entero compacto |
| `bin16` | 32 | 16 botones |
| `frac32.s.map.klineartime.exp` | 28 | Tiempo de envolvente (exponencial) |
| `int2x16` | 23 | Dos enteros de 16 bits |
| `frac32.s.map` | 17 | Bipolar genérico |
| `int32` | 17 | Entero |
| `frac32.u.map.filterq` | 16 | Q de filtro |
| `bin32` | 15 | 32 botones |
| `bool32.tgl` | 13 | Interruptor |

Más: `int32.hradio`, `int32.vradio`, `frac32.s.map.ratio`, `frac32.s.map.kpitch`,
`frac32.u.map.klineartime.reverse`, `frac32.u.map.freq`, `frac32.u.map.kdecaytime`, `bool32.mom`,
`frac32.u.map.gain16`, `bin12`, `frac32.s.map.klineartime.exp2`, `frac32.s.map.lfopitch`.

Cada tipo tiene su clase Java (`axoloti/parameters/Parameter*.java`, **54 ficheros**) con su
comportamiento propio: rango, unidades mostradas, respuesta del ratón, presets.

### Displays: 18 tipos `[V]`

`frac32.vbar.db` (20), `frac4ubyte.vbar` (16), `frac32.vu` (9), `int32.bar16` (5),
`int8array128.vbar` (4), `bool32` (4), `frac4byte.vbar` (4), `int32.hexlabel` (3),
`uint8array128.vbar` (2), y de a uno: `frac32.s.dial`, `frac32.vbar`, `frac32.s.chart`,
`int32.label`, `note.label`, `frac32.u.chart`, `frac32.u.dial`, `int32.bar32`, `vscale`.

### Attribs: 6 tipos `[V]`

`combo` (66), `spinner` (56), `objref` (20), `text` (9), `table` (6), `file` (3).

---

## 2.3 Números del runtime `[V]`

`firmware/axoloti_defines.h:42-45`:

```c
#define SAMPLERATE   48000
#define BUFSIZE      16
#define DOUBLE_BUFSIZE 32
```

- 16 muestras × 48 kHz = **0,33 ms** por bloque, **k-rate ≈ 3 kHz**.
- Un `krate` que recorra el buffer cuesta lo mismo que un `srate`; el límite es la CPU a 168 MHz.
- Precisión: enteros de 32 bits en coma fija. El tono usa **2^21 por semitono** (`MTOF(pitch,freq)`
  en `vocoder 24.axo`). `[V]`
- Un `frac32.u.map` a `63.0` es prácticamente fondo de escala (`c1` del patch de ejemplo). `[I]`

---

## 2.4 Qué tiene que emitir el exportador de fase 1

El contrato mínimo es este:

| Salida | Contenido |
|---|---|
| `<modulo>.axo` | `objdefs` + `obj.normal id="<modulo>"` + inlets/outlets + params + `code.declaration` + `code.krate` |
| `<patch>.axp` | `obj` por instancia (type, name, x, y, params) + `nets` con nombres compuestos |
| Colocación | La carpeta determina la categoría en el Object Finder; el `id` debe ser único en todas las librerías |

Lo que **no** hace falta: `sha`, `uuid`, `helpPatch`, `license`, `attribs`, `displays`.
Lo que **sí** hay que respetar: nombres de puerto y de parámetro (son la interfaz del cable y del
knob), y que el C compile con las macros del firmware.

### Preguntas abiertas del formato

1. **Colisión de `id`**: si dos `.axo` en librerías distintas comparten `id`, ¿cuál gana? El patcher
   busca por nombre y devuelve una lista; hay que ver el desempate en `AxoObjects`. `[?]`
2. **Escala exacta de cada `frac32.*`**: la clase Java de cada tipo define el rango real. Para el
   exportador conviene leer `axoloti/parameters/` antes de asignar valores. `[?]`
3. **Cómo se comporta el patcher con un `.axo` que declara un `code.srate` que lee un inlet
   `frac32buffer` en lugar de un escalar**: el ejemplo `sine lin` lo hace (`inlet_phase`), así que
   está soportado. `[V]`
