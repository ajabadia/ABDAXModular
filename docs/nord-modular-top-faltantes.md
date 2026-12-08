# Nord Modular G1: bloques que faltan por implementar

Generado por `scripts/nm_archive_audit.mjs` el 2026-12-08 sobre `D:/desarrollos/ABDSynths/_RESOURCES/nord modular/archive`.
Solo lectura sobre la coleccion local; el indice deduplicado se escribe fuera de git.

## Cifras reales

- Ficheros `.pch`: **50681** · unicos (SHA-256 normalizado): **32971** (17710 duplicados)
- Con modulos en `[ModuleDump]`: **28931** · sin modulos **4040** (4033 en formato 2.x, 7 con dump v3 vacio): fuera del alcance del importador, no cuentan en porcentajes ni en parciales
- Con el 100 % de sus modulos soportados: **28931** (100 % de los parches con modulos) · el dry-run importa los 28931 parches con modulos, tambien los parciales
- Parciales, con algun modulo sin cubrir: **0** (0.0 %)
- Modulos vistos: **685868** · mapeados a ABDModular: **685868** · cables: **1202246**
- `typeId` sin cubrir: **0** · sin mapear **0** · mapeado a un moduleId ausente **0**
  (la tabla `NM_MODULES` cubre 109 typeIds del G1)

## Areas y fidelidad de parametros

- Con modulos en area Poly (`1`): **28875** parches · en Common (`0`): **1757** · en ambas: **1703**
- Dumps v3 sin modulos truncados (sin `[/ModuleDump]` de cierre): **4**
- Valores de `[ParameterDump]` que el mapeo consume: **1886756** de **3335548** (56.6 %); el resto no tiene regla en `NM_MODULES`

### Top 15 de typeId mapeados que mas parametros descartan

| # | typeId | Nombre | Modulo | Consumidos | Presentes | Descartados | % |
| - | - | - | - | - | - | - | - |
| 1 | 85 | OscSlvFM | pm_sine | 64497 | 322485 | 257988 | 80.0 % |
| 2 | 52 | Multi-Env | env_4l4t | 492520 | 677215 | 184695 | 27.3 % |
| 3 | 17 | EventSeq | step_seq_16 | 96784 | 217696 | 120912 | 55.5 % |
| 4 | 66 | ControlMixer | mixer | 78930 | 197325 | 118395 | 60.0 % |
| 5 | 4 | 2-Output | audio_out | 31052 | 93156 | 62104 | 66.7 % |
| 6 | 115 | NoteVelScal | vca | 182580 | 243440 | 60860 | 25.0 % |
| 7 | 51 | FilterE | vcf | 51872 | 103742 | 51870 | 50.0 % |
| 8 | 7 | OscA | vco | 46584 | 93164 | 46580 | 50.0 % |
| 9 | 20 | ADSR | adsr | 90292 | 135436 | 45144 | 33.3 % |
| 10 | 97 | MasterOsc | vco | 49683 | 82805 | 33122 | 40.0 % |
| 11 | 24 | LFOA | lfo | 17949 | 47864 | 29915 | 62.5 % |
| 12 | 98 | KeyQuant | quantizer | 0 | 29568 | 29568 | 100.0 % |
| 13 | 58 | DrumSynth | drum_synth | 9692 | 38768 | 29076 | 75.0 % |
| 14 | 8 | OscB | vco | 31390 | 56502 | 25112 | 44.4 % |
| 15 | 106 | OscSineBank | sine_harmonics | 3372 | 20232 | 16860 | 83.3 % |

Consumido = valores que el mapeo aplica por posicion (los que exceden sus reglas se descartan).

## Ranking de desbloqueo

- Patches a un bloque de estar completos: **0** (0.0 %) · a dos **0** · a tres **0** · a cuatro o mas **0** · con algun bloque pendiente **0**

| # | typeId | Nombre | Categoria | Cobertura | Cierra | Listo acumulado |
| - | - | - | - | - | - | - |

- Mejor conjunto (greedy, 0 bloques): `ninguno` → listo **28931** (**+0**)
- Los 0 con mas desbloqueo por si solos (ninguno): **28931** (+0)
- Ordenando solo por frecuencia (ninguno): **28931** (+0)
- Cobertura y desbloqueo coinciden en ningun bloque: 0 patches de cobertura y 0 a un bloque.
- Un patch con varios bloques pendientes cuenta una sola vez, cuando ya estan todos cubiertos.

## Dry-run de importacion

- Importan y validan: **28931** de **28931** parches con modulos (**28931** listos + **0** parciales) · fallan al importar **0** · no validan **0**
- La validacion relee el .abdmod serializado con `parseAndValidateAbdmod` y su catalogo; un parcial se valida con los modulos que si llegan.
- Cables: conservados **1207073** · perdidos **2045** entre modulos mapeados y **10** por modulos sin mapear · perdida total **2055** de **1209128** (**0.17 %**; cada cable omitido entre mapeados deja una advertencia)
- Sin perder ningun cable: **27887** (96.4 % de los 28931 importados) · con perdidas: **1044**

### Cables perdidos por bloque

| # | typeId | Nombre | Motivo | Cables | Parches |
| - | - | - | - | - | - |
| 1 | 84 | AD-Env | puerto | 317 | 167 |
| 2 | 15 | NoteSeqA | puerto | 224 | 119 |
| 3 | 20 | ADSR | puerto | 173 | 127 |
| 4 | 17 | EventSeq | puerto | 168 | 122 |
| 5 | 95 | PercOsc | puerto | 143 | 73 |
| 6 | 14 | OscSlvA | puerto | 67 | 56 |
| 7 | 91 | CtrlSeq | puerto | 61 | 41 |
| 8 | 46 | AHD | puerto | 60 | 47 |
| 9 | 66 | ControlMixer | puerto | 56 | 39 |
| 10 | 85 | OscSlvFM | puerto | 54 | 35 |

Los 10 bloques de la tabla suman **1323** de **2055** cables perdidos en los 28931 parches que importan
`sin mapear`: el bloque no esta en `NM_MODULES` y se caen todos sus cables. `puerto`: el bloque esta mapeado pero un conector de su tabla no tiene equivalente, asi que el cable se descarta.

## Bloques G1 sin mapear

No queda ningun bloque del G1 sin mapear: `NM_MODULES` cubre los 109 typeId vistos en la coleccion.
