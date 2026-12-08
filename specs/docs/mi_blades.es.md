# MI Blades - Ksoloti Desktop

## Resumen

Doble SVF morphable entre paso bajo, paso de banda y paso alto, con drive, wavefolder, crossfade y routing dual.

## Flujo de Senal

Audio en `in_1`/`in_2`; `v_oct`, `freq_cv`, `res_cv` y `morph_cv` modulan corte, resonancia y morph. Salidas `out_1`, `out_2`.

## Consejos

- Recorre `morph`: paso bajo al inicio, paso de banda en el centro y paso alto al final.
- `fold` pliega la senal antes de la no linealidad `drive`.
- `crossfade` mezcla los dos filtros; `mode` elige Dual, Series o Parallel.

## Nota Ksoloti

`desktop_only`: SVF TPT dual por voz, sin objeto Ksoloti equivalente.
