# Nord Modular G1: bloques que faltan por implementar

Generado por `scripts/nm_archive_audit.mjs` el 2026-12-05 sobre `D:/desarrollos/ABDSynths/_RESOURCES/nord modular/archive`.
Solo lectura sobre la coleccion local; el indice deduplicado se escribe fuera de git.

## Cifras reales

- Ficheros `.pch`: **50681** · unicos (SHA-256 normalizado): **32971** (17710 duplicados)
- Con modulos en `[ModuleDump]`: **28931** · sin modulos **4040** (4033 en formato 2.x, 7 con dump v3 vacio): fuera del alcance del importador, no cuentan en porcentajes ni en parciales
- Con el 100 % de sus modulos soportados: **23080** (79.8 % de los parches con modulos) · el dry-run importa los 28931 parches con modulos, tambien los parciales
- Parciales, con algun modulo sin cubrir: **5851** (20.2 %)
- Modulos vistos: **685868** · mapeados a ABDModular: **672343** · cables: **1202246**
- `typeId` sin cubrir: **19** · sin mapear **19** · mapeado a un moduleId ausente **0**
  (la tabla `NM_MODULES` cubre 90 typeIds del G1)

## Areas y fidelidad de parametros

- Con modulos en area Poly (`1`): **28875** parches · en Common (`0`): **1757** · en ambas: **1703**
- Dumps v3 sin modulos truncados (sin `[/ModuleDump]` de cierre): **4**
- Valores de `[ParameterDump]` que el mapeo consume: **1576829** de **3289717** (47.9 %); el resto no tiene regla en `NM_MODULES`

### Top 15 de typeId mapeados que mas parametros descartan

| # | typeId | Nombre | Modulo | Consumidos | Presentes | Descartados | % |
| - | - | - | - | - | - | - | - |
| 1 | 85 | OscSlvFM | pm_sine | 64497 | 322485 | 257988 | 80.0 % |
| 2 | 17 | EventSeq | step_seq_16 | 0 | 217696 | 217696 | 100.0 % |
| 3 | 52 | Multi-Env | env_4l4t | 492520 | 677215 | 184695 | 27.3 % |
| 4 | 66 | ControlMixer | mixer | 78930 | 197325 | 118395 | 60.0 % |
| 5 | 51 | FilterE | vcf | 20750 | 103742 | 82992 | 80.0 % |
| 6 | 4 | 2-Output | audio_out | 31052 | 93156 | 62104 | 66.7 % |
| 7 | 115 | NoteVelScal | vca | 182580 | 243440 | 60860 | 25.0 % |
| 8 | 7 | OscA | vco | 37268 | 93164 | 55896 | 60.0 % |
| 9 | 91 | CtrlSeq | step_seq_16 | 0 | 55176 | 55176 | 100.0 % |
| 10 | 97 | MasterOsc | vco | 33122 | 82805 | 49683 | 60.0 % |
| 11 | 20 | ADSR | adsr | 90292 | 135436 | 45144 | 33.3 % |
| 12 | 24 | LFOA | lfo | 11966 | 47864 | 35898 | 75.0 % |
| 13 | 8 | OscB | vco | 25112 | 56502 | 31390 | 55.6 % |
| 14 | 98 | KeyQuant | quantizer | 0 | 29568 | 29568 | 100.0 % |
| 15 | 58 | DrumSynth | drum_synth | 9692 | 38768 | 29076 | 75.0 % |

Consumido = valores que el mapeo aplica por posicion (los que exceden sus reglas se descartan).

## Ranking de desbloqueo

- Patches a un bloque de estar completos: **4184** (14.5 %) · a dos **1169** · a tres **394** · a cuatro o mas **104** · con algun bloque pendiente **5851**

| # | typeId | Nombre | Categoria | Cobertura | Cierra | Listo acumulado |
| - | - | - | - | - | - | - |
| 1 | 45 | VocalFilter | Filter | 1492 | 860 | 23940 |
| 2 | 99 | PatternGen | LFO | 1327 | 842 | 24782 |
| 3 | 77 | ClkDivFix | Logic | 528 | 389 | 25171 |
| 4 | 27 | LFOSlvB | LFO | 509 | 385 | 25556 |
| 5 | 16 | PortamentoB | Control | 466 | 359 | 25915 |
| 6 | 111 | LevMult | Mixer | 673 | 373 | 26288 |

- Mejor conjunto (greedy, 6 bloques): `45, 99, 77, 27, 16, 111` → listo **26288** (**+3208**)
- Los 6 con mas desbloqueo por si solos (45, 99, 16, 27, 77, 111): **26288** (+3208)
- Ordenando solo por frecuencia (45, 99, 111, 112, 77, 27): **26286** (+3206)
- Cobertura y desbloqueo coinciden en VocalFilter (#45): 1492 patches de cobertura y 860 a un bloque.
- Un patch con varios bloques pendientes cuenta una sola vez, cuando ya estan todos cubiertos.

## Dry-run de importacion

- Importan y validan: **28931** de **28931** parches con modulos (**23080** listos + **5851** parciales) · fallan al importar **0** · no validan **0**
- La validacion relee el .abdmod serializado con `parseAndValidateAbdmod` y su catalogo; un parcial se valida con los modulos que si llegan.
- Cables: conservados **1079062** · perdidos **84040** entre modulos mapeados y **39144** por modulos sin mapear · perdida total **123184** de **1202246** (**10.25 %**; cada cable omitido entre mapeados deja una advertencia)
- Sin perder ningun cable: **8925** (30.8 % de los 28931 importados) · con perdidas: **20006**

### Cables perdidos por bloque

| # | typeId | Nombre | Motivo | Cables | Parches |
| - | - | - | - | - | - |
| 1 | 85 | OscSlvFM | puerto | 61553 | 10690 |
| 2 | 99 | PatternGen | sin mapear | 8762 | 1324 |
| 3 | 45 | VocalFilter | sin mapear | 7243 | 1491 |
| 4 | 89 | CompareAB | sin mapear | 2928 | 413 |
| 5 | 111 | LevMult | sin mapear | 2873 | 671 |
| 6 | 100 | KeybSplit | sin mapear | 2429 | 192 |
| 7 | 77 | ClkDivFix | sin mapear | 2100 | 527 |
| 8 | 112 | LevAdd | sin mapear | 2045 | 602 |
| 9 | 23 | Mod-Env | puerto | 1914 | 676 |
| 10 | 16 | PortamentoB | sin mapear | 1893 | 463 |

Los 10 bloques de la tabla suman **93740** de **123184** cables perdidos en los 28931 parches que importan
`sin mapear`: el bloque no esta en `NM_MODULES` y se caen todos sus cables. `puerto`: el bloque esta mapeado pero un conector de su tabla no tiene equivalente, asi que el cable se descarta.

## Top 20 de bloques G1 que mas se repiten y faltan

| # | typeId | Nombre | Categoria | Motivo | Patches unicos | Apariciones | % de patches |
| - | - | - | - | - | - | - | - |
| 1 | 45 | VocalFilter | Filter | sin mapear | 1492 | 1896 | 5.2 % |
| 2 | 99 | PatternGen | LFO | sin mapear | 1327 | 2272 | 4.6 % |
| 3 | 111 | LevMult | Mixer | sin mapear | 673 | 1430 | 2.3 % |
| 4 | 112 | LevAdd | Mixer | sin mapear | 602 | 979 | 2.1 % |
| 5 | 77 | ClkDivFix | Logic | sin mapear | 528 | 557 | 1.8 % |
| 6 | 27 | LFOSlvB | LFO | sin mapear | 509 | 821 | 1.8 % |
| 7 | 16 | PortamentoB | Control | sin mapear | 466 | 544 | 1.6 % |
| 8 | 89 | CompareAB | Logic | sin mapear | 414 | 819 | 1.4 % |
| 9 | 67 | NoteDetect | In/Out | sin mapear | 347 | 1223 | 1.2 % |
| 10 | 22 | PartialGen | Control | sin mapear | 340 | 589 | 1.2 % |
| 11 | 32 | FilterBank | Filter | sin mapear | 330 | 410 | 1.1 % |
| 12 | 36 | PosEdgeDelay | Logic | sin mapear | 237 | 349 | 0.8 % |
| 13 | 100 | KeybSplit | In/Out | sin mapear | 193 | 633 | 0.7 % |
| 14 | 88 | 1-4Switch | Mixer | sin mapear | 178 | 348 | 0.6 % |
| 15 | 3 | 4Output | In/Out | sin mapear | 161 | 171 | 0.6 % |
| 16 | 64 | NegEdgeDelay | Logic | sin mapear | 152 | 192 | 0.5 % |
| 17 | 114 | 2to1Fade | Mixer | sin mapear | 110 | 156 | 0.4 % |
| 18 | 72 | NoteScaler | Control | sin mapear | 103 | 114 | 0.4 % |
| 19 | 113 | 1to2Fade | Mixer | sin mapear | 15 | 22 | 0.1 % |

Cada patch cuenta una sola vez por bloque (presencia), y las apariciones suman todas las instancias.
