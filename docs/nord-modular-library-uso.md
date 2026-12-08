# Nord Modular G1: bloques que faltan por implementar

Generado por `scripts/nm_archive_audit.mjs` el 2026-12-07 sobre `D:/desarrollos/ABDSynths/_RESOURCES/nord modular/library`.
Solo lectura sobre la coleccion local; el indice deduplicado se escribe fuera de git.

## Cifras reales

- Ficheros `.pch`: **753** · unicos (SHA-256 normalizado): **753** (0 duplicados)
- Con modulos en `[ModuleDump]`: **753** · sin modulos **0** (0 en formato 2.x, 0 con dump v3 vacio): fuera del alcance del importador, no cuentan en porcentajes ni en parciales
- Con el 100 % de sus modulos soportados: **753** (100 % de los parches con modulos) · el dry-run importa los 753 parches con modulos, tambien los parciales
- Parciales, con algun modulo sin cubrir: **0** (0.0 %)
- Modulos vistos: **16578** · mapeados a ABDModular: **16578** · cables: **25812**
- `typeId` sin cubrir: **0** · sin mapear **0** · mapeado a un moduleId ausente **0**
  (la tabla `NM_MODULES` cubre 109 typeIds del G1)

## Areas y fidelidad de parametros

- Con modulos en area Poly (`1`): **744** parches · en Common (`0`): **69** · en ambas: **60**
- Dumps v3 sin modulos truncados (sin `[/ModuleDump]` de cierre): **0**
- Valores de `[ParameterDump]` que el mapeo consume: **42828** de **81855** (52.3 %); el resto no tiene regla en `NM_MODULES`

### Top 15 de typeId mapeados que mas parametros descartan

| # | typeId | Nombre | Modulo | Consumidos | Presentes | Descartados | % |
| - | - | - | - | - | - | - | - |
| 1 | 17 | EventSeq | step_seq_16 | 4928 | 11088 | 6160 | 55.6 % |
| 2 | 66 | ControlMixer | mixer | 1976 | 4940 | 2964 | 60.0 % |
| 3 | 51 | FilterE | vcf | 2545 | 5090 | 2545 | 50.0 % |
| 4 | 7 | OscA | vco | 2370 | 4740 | 2370 | 50.0 % |
| 5 | 20 | ADSR | adsr | 3756 | 5634 | 1878 | 33.3 % |
| 6 | 4 | 2-Output | audio_out | 837 | 2511 | 1674 | 66.7 % |
| 7 | 58 | DrumSynth | drum_synth | 528 | 2112 | 1584 | 75.0 % |
| 8 | 24 | LFOA | lfo | 852 | 2272 | 1420 | 62.5 % |
| 9 | 98 | KeyQuant | quantizer | 0 | 1358 | 1358 | 100.0 % |
| 10 | 106 | OscSineBank | sine_harmonics | 196 | 1176 | 980 | 83.3 % |
| 11 | 92 | FilterF | vcf | 382 | 1337 | 955 | 71.4 % |
| 12 | 102 | Phaser | phaser4 | 345 | 1265 | 920 | 72.7 % |
| 13 | 26 | LFOC | lfo | 446 | 1338 | 892 | 66.7 % |
| 14 | 95 | PercOsc | edrum_kick | 606 | 1414 | 808 | 57.1 % |
| 15 | 21 | Compressor | fair_comp | 96 | 864 | 768 | 88.9 % |

Consumido = valores que el mapeo aplica por posicion (los que exceden sus reglas se descartan).

## Ranking de desbloqueo

- Patches a un bloque de estar completos: **0** (0.0 %) · a dos **0** · a tres **0** · a cuatro o mas **0** · con algun bloque pendiente **0**

| # | typeId | Nombre | Categoria | Cobertura | Cierra | Listo acumulado |
| - | - | - | - | - | - | - |

- Mejor conjunto (greedy, 0 bloques): `ninguno` → listo **753** (**+0**)
- Los 0 con mas desbloqueo por si solos (ninguno): **753** (+0)
- Ordenando solo por frecuencia (ninguno): **753** (+0)
- Cobertura y desbloqueo coinciden en ningun bloque: 0 patches de cobertura y 0 a un bloque.
- Un patch con varios bloques pendientes cuenta una sola vez, cuando ya estan todos cubiertos.

## Dry-run de importacion

- Importan y validan: **753** de **753** parches con modulos (**753** listos + **0** parciales) · fallan al importar **0** · no validan **0**
- La validacion relee el .abdmod serializado con `parseAndValidateAbdmod` y su catalogo; un parcial se valida con los modulos que si llegan.
- Cables: conservados **24988** · perdidos **824** entre modulos mapeados y **0** por modulos sin mapear · perdida total **824** de **25812** (**3.19 %**; cada cable omitido entre mapeados deja una advertencia)
- Sin perder ningun cable: **424** (56.3 % de los 753 importados) · con perdidas: **329**

### Cables perdidos por bloque

| # | typeId | Nombre | Motivo | Cables | Parches |
| - | - | - | - | - | - |
| 1 | 102 | Phaser | puerto | 98 | 47 |
| 2 | 23 | Mod-Env | puerto | 79 | 28 |
| 3 | 62 | Overdrive | puerto | 67 | 50 |
| 4 | 107 | SpectralOsc | puerto | 63 | 43 |
| 5 | 85 | OscSlvFM | puerto | 61 | 28 |
| 6 | 7 | OscA | puerto | 60 | 51 |
| 7 | 95 | PercOsc | puerto | 47 | 22 |
| 8 | 13 | OscSlvE | puerto | 42 | 29 |
| 9 | 68 | ClkGen | puerto | 37 | 33 |
| 10 | 118 | Digitizer | puerto | 36 | 29 |

Los 10 bloques de la tabla suman **590** de **824** cables perdidos en los 753 parches que importan
`sin mapear`: el bloque no esta en `NM_MODULES` y se caen todos sus cables. `puerto`: el bloque esta mapeado pero un conector de su tabla no tiene equivalente, asi que el cable se descarta.

## Bloques G1 sin mapear

No queda ningun bloque del G1 sin mapear: `NM_MODULES` cubre los 109 typeId vistos en la coleccion.
