# Portabilidad de los bancos Nord Modular G1 (.axp / .pd)

Generado por `scripts/audit_nm_export_portability.mjs` el 2026-12-05.
Cada preset se exporta en memoria con `exportPatchText`; no se escribe ningun fichero de audio ni de patch.

## Cifras por banco

Un preset cuenta como limpio cuando la exportacion no queda bloqueada y no pierde ningun modulo.

| Banco | Presets | .axp stock | .axp abd_custom | .pd | Bloqueados stock | .axp releidos |
|---|---:|---:|---:|---:|---:|---:|
| G1 Factory presets (100 % portable) | 134 | 25 (18.7 %) | 26 (19.4 %) | 134 (100.0 %) | 0 | 268 OK / 0 fallos |
| Nord Modular G1 (100 % portable) | 100 | 31 (31.0 %) | 34 (34.0 %) | 100 (100.0 %) | 0 | 200 OK / 0 fallos |

## Totales

- Presets auditados: **234**
- Limpios a .axp stock: **56** (23.9 %) · a .axp abd_custom: **60** (25.6 %)
- Limpios a .pd: **234** (100.0 %)
- Bloqueados sin ningun modulo portable: stock **0** · abd_custom **0**
- .axp releidos con parseAxpXml: **468** · fallos **0**

## Bloques que bloquean la portabilidad al hardware Ksoloti

Ranking por numero de presets que pierden ese bloque en el perfil stock (entre parentesis, los que ademas lo pierden con el Pack ABD Custom).

| # | Modulo | Presets afectados | Con abd_custom |
|---:|---|---:|---:|
| 1 | chorus | 123 (52.6 %) | 123 |
| 2 | const_cv | 41 (17.5 %) | 41 |
| 3 | clock_sync | 34 (14.5 %) | 34 |
| 4 | drum_synth | 28 (12.0 %) | 28 |
| 5 | vocoder | 20 (8.5 %) | 20 |
| 6 | noise_gate | 18 (7.7 %) | 0 |
| 7 | env_4l4t | 16 (6.8 %) | 0 |
| 8 | wavefolder | 12 (5.1 %) | 0 |
| 9 | fair_comp | 11 (4.7 %) | 11 |
| 10 | wave_shaper | 11 (4.7 %) | 11 |
| 11 | vox_osc | 6 (2.6 %) | 0 |
| 12 | phaser4 | 5 (2.1 %) | 5 |
| 13 | ring_mod | 1 (0.4 %) | 1 |
