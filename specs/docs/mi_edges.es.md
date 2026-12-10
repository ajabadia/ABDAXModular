# MI Edges - Ksoloti Desktop

## Resumen

Cuatro voces chiptune 8-bit originales MIT: pulso variable, triangulo cuantizado, LFSR periodico corto, `v_oct_1..4`, `level_1..4`.

## Flujo de Senal

Entradas `v_oct_1`, `v_oct_2`, `v_oct_3`, `v_oct_4`. `pw_1`, `pw_2`, `tri_bits`, `lfsr_mode`, `level_1`, `level_2`, `level_3`, `level_4`. Salidas `out`, `aux`.

## Consejos

- `pw_1`/`pw_2` regulan pulso; `tri_bits` reduce resolucion del triangulo `1..4`.
- `lfsr_mode` cambia periodo corto `15/255`.
- Las entradas `v_oct_N` libres siguen `v_oct_1`; `out` mezcla y `aux` mantiene respuesta alternativa.

## Nota Ksoloti

Implementacion original **MIT**, no se copia ni usa codigo/tablas GPL v3 de edges. Sin datos binarios.
