# Cobertura del importador Nord Modular G1 (.pch)

Motor puro: `WebUI/src/io/pchImporter.mjs` (parser + importador) y `WebUI/src/io/pchTables.mjs`
(tabla `typeId` -> modulo ABD + escalas). Tests: `scripts/pch_importer.test.mjs`.
La conexion con `fileDropPipeline.mjs` / `axpImportModal.mjs` queda para la integracion final.

## Formato leido

Bloques `[Header]` (`Version=`), `[ModuleDump]` (cuadruplas `indice typeId x y`, la primera linea
del bloque lleva el area delante), `[CableDump]`, `[ParameterDump]` (`indice typeId count v...` con area en
la primera linea) y `[NameDump]` (`area indice nombre`). Cada area (0 = comun, 1 = poly) se procesa
por separado; `PolyAreaIn` (#127) se mapea a `audio_in` como puente poly -> comun.

`[CableDump]` guarda 7 enteros por cable: `color, moduloA, conectorA, tipoA, moduloB, conectorB,
tipoB`, con `tipo` 0 = entrada y 1 = salida (formato de `PchFileIO` de Animatek NME). Segun el patch
el area del bloque viene en una linea propia o pegada delante de la primera fila; el parser acepta
las dos formas y no pierde ninguna fila.

La orientacion de cada cable no se deduce de la posicion sino de los flags de direccion, validados
contra los conectores de `NM_MODULES`: si el extremo marcado como salida no existe en la tabla pero
el otro si, el cable se invierte. Las filas entrada-entrada son cadenas "daisy chain" del G1 y se
resuelven conectando a la segunda entrada la misma fuente que alimenta la primera.

`ADSR` (#20), `Mod-Env` (#23) y `AD-Env` (#84) son en el G1 envolvente + VCA. Se expanden a dos
modulos ABD (`adsr`/`env_ad` + `vca`) con un cable interno `env -> cv`, marcado con id `pch_x_*`,
para conservar la ruta de audio (`in`/`out`) que el catalogo no tiene en un solo modulo.

## Muestras reales verificadas (`docs/temp/nm_samples/`)

Descargadas de `electro-music.org/nm_classic/011_9_Factory_Presets/Factory_Presets_Version_3.03/`.

| Patch | Modulos G1 | Cables `.pch` | Modulos ABD | Cables `.pch` importados | Internos | Omitidos |
| --- | --- | --- | --- | --- | --- | --- |
| AmbiensOrgWAP | 16 | 23 | 17 | 21 | 0 | 2 |
| B3bigPG+ | 42 | 69 | 46 | 67 | 5 | 0 (2 con Constant) |
| CommonFBlues | 52 | 90 | 55 | 84 | 3 | 5 (1 con Constant) |
| CommonThief | 20 | 26 | 21 | 24 | 0 | 2 |
| CrazyVocoder | 9 | 9 | 9 | 9 | 0 | 0 |
| DryIsTheWord | 13 | 16 | 14 | 14 | 1 | 2 |
| FME-Bass | 17 | 25 | 22 | 25 | 5 | 0 |
| FatSquare | 13 | 12 | 14 | 12 | 1 | 0 |

Cada fila de `[CableDump]` acaba en un cable o en un aviso: `cables + omitidos + cables con modulo
sin mapear = filas del .pch` en las 8 muestras (lo comprueba `pch_importer.test.mjs`). Las muestras
sin conectores huerfanos (FME-Bass, FatSquare, CrazyVocoder) tienen paridad exacta tras descontar
los cables internos de las envolventes expandidas. Los 11 cables omitidos restantes usan conectores
que el catalogo no tiene: `amp` de PercOsc (#95), `center freq mod` del Phaser (#102),
`attack mod` del Mod-Env (#23), `overdrive mod` del Overdrive (#62), `spectral shape mod` del
SpectralOsc (#107), `sync`/cadenas entrada-entrada sin fuente y los patches de `Constant` (#43).

Los 8 patches producen `.abdmod` que pasan `parseAndValidateAbdmod` (maximo un cable por entrada,
sin puertos inexistentes). El unico `typeId` que queda sin mapear en estas muestras es `43`
(Constant): su unico parametro (`value` + `unipolar`) es estatico por patch y no tiene equivalente
directo como fuente de CV en el catalogo actual.

## Escalado de `[ParameterDump]` (0..127)

| Escala | Uso | Formula |
| --- | --- | --- |
| `uni` | niveles, mezclas, pan, drive, decay normalizado | `v / 127` |
| `bi` | polarizadores, inversiones | `(v - 64) / 63` |
| `semi` | semitonos de osciladores (-24..24) | `round(v - 64)` |
| `detune` | fine tune (-100..100 cents) | `(v - 64) / 63 * 50` |
| `hz` | frecuencias de filtro | exponencial 20 Hz .. 18 kHz |
| `timeSec` | ataques, decays, releases | exponencial 1 ms .. 10 s |
| `lfoHz` | rate de LFO (0.05..25 Hz) o chorus/phaser (0.1..8 / 0.1..10) | exponencial |
| `raw` | formas de onda y modos discretos (el .pch guarda 0..maxValue, no 0..127) | `clamp(round(v), 0, max)` |
| `dB` | bandas de EQ | `(v - 64) / 63 * 9` |

Todo valor se recorta luego al `[min, max]` real del parametro destino en `specs/modules`.

Medido en las 8 muestras de `docs/temp/nm_samples`: el numero de valores de cada linea de
`[ParameterDump]` coincide con los parametros `class="parameter"` de `modules.xml`. Los parametros
`class="custom"` de display (`freq display units`) no se guardan, asi que el indice 0 del dump es el
primer parametro real del modulo (freq coarse, frequency, level) y no hay desplazamiento.

## Cobertura de `typeId` G1

71 de los 109 modulos exportados por la descripcion oficial del G1 (NME `modules.xml`, OS 3.3)
tienen equivalente verificado en `specs/modules`: Keyboard/MIDI (#1, #63), AudioIn (#2, #127),
Audio Out (#4, #5), OscA/B/C y slaves (#7..#14, #85, #96, #97, #106, #107), Noise (#31 -> `noise_sh`
con `color` -> `mode`), PWM/AM/FM solo en los conectores que existen en el destino, LFOs (#24..#30,
#80), Mixer (#19, #40, #66), VCA (#44), Envelopes ADSR/Mod-Env/AD/AHD (#20, #23, #84, #46),
EnvFollower (#71), Compressor/Expander (#21, #105), Filtros (#49..#51, #86, #87, #92 ->
`multimode_svf`/`vcf`), S&H (#53), Quantizer (#54), Polarizer (#57), Comparator (#59),
Overdrive (#62), ClkGen (#68), LogicProc (#73 -> `gate_and`), WaveWrap (#74 -> `wavefolder`),
Delay (#78), Shaper (#83), Secuenciadores (#17, #90, #91), Chorus (#94), PercOsc y DrumSynth
(#95, #58 -> `edrum_kick`), Phaser (#102), EQ (#103, #104 -> `graphic_eq`), Vocoder (#108),
RingMod (#117), Digitizer (#118 -> `bitcrusher`).

Cada entrada de la tabla se valida en el test contra `specs/modules`: el `moduleId` existe, cada
puerto `in`/`out` existe con su direccion correcta y cada parametro mapeado existe en el spec.

### Modulos G1 sin equivalente (38)

`3 4Output`, `10 OscSlvB`, `12 OscSlvD`, `15 NoteSeqA`, `16 PortamentoB`, `22 PartialGen`,
`27 LFOSlvB`, `32 FilterBank`, `35 RndPulsGen`, `36 PosEdgeDelay`, `38 Pulse`, `43 Constant`,
`45 VocalFilter`, `52 Multi-Env`, `61 Clip`, `64 NegEdgeDelay`, `65 MIDIGlobal`, `67 NoteDetect`,
`69 ClkDiv`, `70 LogicInv`, `72 NoteScaler`, `75 NoteQuant`, `76 OnOff`, `77 ClkDivFix`,
`79 4-1Switch`, `81 Amplifier`, `82 Diode`, `88 1-4Switch`, `89 CompareAB`, `98 KeyQuant`,
`99 PatternGen`, `100 KeybSplit`, `110 RandomGen`, `111 LevMult`, `112 LevAdd`, `113 1to2Fade`,
`114 2to1Fade`, `115 NoteVelScal`.

Los mas frecuentes en patches reales de la comunidad son `32 FilterBank`, `52 Multi-Env`,
`45 VocalFilter` y `43 Constant`; requieren modulos nuevos en `specs/` antes de poder mapearse sin
inventar puertos.

## Limitaciones conocidas

- `[CableDump]` varia entre patches: el area puede venir en linea aparte o embebida en la primera
  fila, y el origen puede ocupar el primer o el segundo extremo. El parser lee siempre 7 campos y la
  orientacion sale de los flags validados contra `NM_MODULES`. Los cables cuyo conector G1 no tiene
  equivalente en el modulo ABD se omiten con aviso, en lugar de inventar un puerto.
- `[ParameterDump]` no incluye los parametros de display (`class="custom"`): se verifico contando los
  valores de las 8 muestras contra `modules.xml`, de modo que el indice 0 es el primer parametro real
  y no hay desplazamiento. Los indices de `NM_MODULES` siguen esa medicion (los fija
  `scripts/pch_params.test.mjs`); el valor se recorta al rango real del parametro destino, nunca fuera
  de `[min, max]`.
- Estados de modulo (morphs, secuencias de notas, valores de `Constant`) no se transportan.
