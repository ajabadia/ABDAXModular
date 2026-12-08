# MI Ripples · Ksoloti Desktop

## Resumen

Filtro OTA de estilo liquido con salidas de 2 y 4 polos, resonancia autooscilante y saturacion de entrada por `drive`.

## Flujo de Senal

La senal entra por `in`; `v_oct` y `cutoff_cv` suman octavas al corte y `res_cv` mueve la resonancia. Salidas `out_lp4`, `out_lp2` y `out_bp`.

## Consejos

- `out_lp2` conserva mas agudos que `out_lp4` con el mismo corte.
- Sube `resonance` cerca del final para oir la autooscilacion del ladder.
- `drive` satura antes del filtro: engorda sin subir el nivel de salida.

## Nota Ksoloti

`desktop_only`: escalera de cuatro polos con saturacion tanh y sobremuestreo x2; la resonancia se limita a 3,9 para no desbordar. `out_bp` se obtiene de las tomas de 2 y 4 polos.
