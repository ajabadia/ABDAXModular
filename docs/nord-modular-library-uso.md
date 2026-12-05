# Nord Modular G1: bloques que faltan por implementar

Generado por `scripts/nm_archive_audit.mjs` el 2026-12-05 sobre `D:/desarrollos/ABDSynths/_RESOURCES/nord modular/library`.
Solo lectura sobre la coleccion local; el indice deduplicado se escribe fuera de git.

## Cifras reales

- Ficheros `.pch`: **753** · unicos (SHA-256 normalizado): **753** (0 duplicados)
- Con modulos en `[ModuleDump]`: **753** · sin modulos **0** (0 en formato 2.x, 0 con dump v3 vacio): fuera del alcance del importador, no cuentan en porcentajes ni en parciales
- Con el 100 % de sus modulos soportados: **481** (63.9 % de los parches con modulos) · el dry-run importa los 753 parches con modulos, tambien los parciales
- Parciales, con algun modulo sin cubrir: **272** (36.1 %)
- Modulos vistos: **16578** · mapeados a ABDModular: **15924** · cables: **25812**
- `typeId` sin cubrir: **17** · sin mapear **17** · mapeado a un moduleId ausente **0**
  (la tabla `NM_MODULES` cubre 90 typeIds del G1)

## Areas y fidelidad de parametros

- Con modulos en area Poly (`1`): **744** parches · en Common (`0`): **69** · en ambas: **60**
- Dumps v3 sin modulos truncados (sin `[/ModuleDump]` de cierre): **0**
- Valores de `[ParameterDump]` que el mapeo consume: **29751** de **79165** (37.6 %); el resto no tiene regla en `NM_MODULES`

### Top 15 de typeId mapeados que mas parametros descartan

| # | typeId | Nombre | Modulo | Consumidos | Presentes | Descartados | % |
| - | - | - | - | - | - | - | - |
| 1 | 17 | EventSeq | step_seq_16 | 0 | 11088 | 11088 | 100.0 % |
| 2 | 51 | FilterE | vcf | 1018 | 5090 | 4072 | 80.0 % |
| 3 | 66 | ControlMixer | mixer | 1976 | 4940 | 2964 | 60.0 % |
| 4 | 7 | OscA | vco | 1896 | 4740 | 2844 | 60.0 % |
| 5 | 20 | ADSR | adsr | 3756 | 5634 | 1878 | 33.3 % |
| 6 | 24 | LFOA | lfo | 568 | 2272 | 1704 | 75.0 % |
| 7 | 4 | 2-Output | audio_out | 837 | 2511 | 1674 | 66.7 % |
| 8 | 58 | DrumSynth | drum_synth | 528 | 2112 | 1584 | 75.0 % |
| 9 | 98 | KeyQuant | quantizer | 0 | 1358 | 1358 | 100.0 % |
| 10 | 90 | NoteSeqB | step_seq_16 | 0 | 1197 | 1197 | 100.0 % |
| 11 | 102 | Phaser | phaser4 | 115 | 1265 | 1150 | 90.9 % |
| 12 | 91 | CtrlSeq | step_seq_16 | 0 | 1140 | 1140 | 100.0 % |
| 13 | 95 | PercOsc | edrum_kick | 404 | 1414 | 1010 | 71.4 % |
| 14 | 106 | OscSineBank | sine_harmonics | 196 | 1176 | 980 | 83.3 % |
| 15 | 92 | FilterF | vcf | 382 | 1337 | 955 | 71.4 % |

Consumido = valores que el mapeo aplica por posicion (los que exceden sus reglas se descartan).

## Ranking de desbloqueo

- Patches a un bloque de estar completos: **208** (27.6 %) · a dos **41** · a tres **19** · a cuatro o mas **4** · con algun bloque pendiente **272**

| # | typeId | Nombre | Categoria | Cobertura | Cierra | Listo acumulado |
| - | - | - | - | - | - | - |
| 1 | 99 | PatternGen | LFO | 92 | 57 | 538 |
| 2 | 45 | VocalFilter | Filter | 77 | 58 | 596 |
| 3 | 16 | PortamentoB | Control | 51 | 46 | 642 |
| 4 | 77 | ClkDivFix | Logic | 32 | 21 | 663 |
| 5 | 32 | FilterBank | Filter | 13 | 11 | 674 |
| 6 | 67 | NoteDetect | In/Out | 10 | 9 | 683 |

- Mejor conjunto (greedy, 6 bloques): `99, 45, 16, 77, 32, 67` → listo **683** (**+202**)
- Los 6 con mas desbloqueo por si solos (99, 45, 16, 77, 27, 32): **682** (+201)
- Ordenando solo por frecuencia (99, 45, 16, 77, 111, 89): **681** (+200)
- Cobertura y desbloqueo coinciden en PatternGen (#99): 92 patches de cobertura y 57 a un bloque.
- Un patch con varios bloques pendientes cuenta una sola vez, cuando ya estan todos cubiertos.

## Dry-run de importacion

- Importan y validan: **753** de **753** parches con modulos (**481** listos + **272** parciales) · fallan al importar **0** · no validan **0**
- La validacion relee el .abdmod serializado con `parseAndValidateAbdmod` y su catalogo; un parcial se valida con los modulos que si llegan.
- Cables: conservados **22719** · perdidos **949** entre modulos mapeados y **2144** por modulos sin mapear · perdida total **3093** de **25812** (**11.98 %**; cada cable omitido entre mapeados deja una advertencia)
- Sin perder ningun cable: **309** (41.0 % de los 753 importados) · con perdidas: **444**

### Cables perdidos por bloque

| # | typeId | Nombre | Motivo | Cables | Parches |
| - | - | - | - | - | - |
| 1 | 99 | PatternGen | sin mapear | 970 | 92 |
| 2 | 45 | VocalFilter | sin mapear | 419 | 77 |
| 3 | 16 | PortamentoB | sin mapear | 199 | 51 |
| 4 | 77 | ClkDivFix | sin mapear | 126 | 31 |
| 5 | 89 | CompareAB | sin mapear | 104 | 15 |
| 6 | 102 | Phaser | puerto | 96 | 47 |
| 7 | 67 | NoteDetect | sin mapear | 80 | 9 |
| 8 | 95 | PercOsc | puerto | 79 | 24 |
| 9 | 23 | Mod-Env | puerto | 68 | 27 |
| 10 | 85 | OscSlvFM | puerto | 58 | 26 |

Los 10 bloques de la tabla suman **2199** de **3093** cables perdidos en los 753 parches que importan
`sin mapear`: el bloque no esta en `NM_MODULES` y se caen todos sus cables. `puerto`: el bloque esta mapeado pero un conector de su tabla no tiene equivalente, asi que el cable se descarta.

## Top 20 de bloques G1 que mas se repiten y faltan

| # | typeId | Nombre | Categoria | Motivo | Patches unicos | Apariciones | % de patches |
| - | - | - | - | - | - | - | - |
| 1 | 99 | PatternGen | LFO | sin mapear | 92 | 249 | 12.2 % |
| 2 | 45 | VocalFilter | Filter | sin mapear | 77 | 109 | 10.2 % |
| 3 | 16 | PortamentoB | Control | sin mapear | 51 | 78 | 6.8 % |
| 4 | 77 | ClkDivFix | Logic | sin mapear | 32 | 34 | 4.2 % |
| 5 | 111 | LevMult | Mixer | sin mapear | 19 | 28 | 2.5 % |
| 6 | 89 | CompareAB | Logic | sin mapear | 15 | 33 | 2.0 % |
| 7 | 112 | LevAdd | Mixer | sin mapear | 14 | 18 | 1.9 % |
| 8 | 32 | FilterBank | Filter | sin mapear | 13 | 13 | 1.7 % |
| 9 | 27 | LFOSlvB | LFO | sin mapear | 11 | 11 | 1.5 % |
| 10 | 67 | NoteDetect | In/Out | sin mapear | 10 | 43 | 1.3 % |
| 11 | 22 | PartialGen | Control | sin mapear | 8 | 9 | 1.1 % |
| 12 | 72 | NoteScaler | Control | sin mapear | 7 | 7 | 0.9 % |
| 13 | 64 | NegEdgeDelay | Logic | sin mapear | 6 | 7 | 0.8 % |
| 14 | 100 | KeybSplit | In/Out | sin mapear | 4 | 7 | 0.5 % |
| 15 | 3 | 4Output | In/Out | sin mapear | 4 | 4 | 0.5 % |
| 16 | 36 | PosEdgeDelay | Logic | sin mapear | 3 | 3 | 0.4 % |
| 17 | 114 | 2to1Fade | Mixer | sin mapear | 1 | 1 | 0.1 % |

Cada patch cuenta una sola vez por bloque (presencia), y las apariciones suman todas las instancias.
