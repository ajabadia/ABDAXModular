# MI Beads - Ksoloti Desktop

## Resumen

Buffer granular estereo inspirado en Beads: modos Delay, Grain y Wave con freeze, pitch, size, density, texture, feedback y mezcla.

## Flujo de Senal

Entradas `in_l`, `in_r`, `trig`, `freeze`, `time_cv`, `pitch_cv`, `density_cv`. Salidas `out_l`, `out_r`.

## Consejos

- `mode` cambia el comportamiento: Delay para ecos, Grain para nubes, Wave para barrido de tabla.
- `freeze` retiene el buffer; `trig` siembra granos en modo Grain.
- `density`/`size` controlan cantidad y duracion de granos.

## Nota Ksoloti

`desktop_only`, implementacion original MIT. No usa codigo GPL v3 ni tablas propietarias.
