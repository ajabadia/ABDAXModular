# MI Warps · Ksoloti Desktop

## Resumen

Cross-modulador con cinco algoritmos en el orden de Warps (crossfade, plegado, anillo analogico, anillo digital y XOR de bits) fundidos por `algorithm` y su CV, con niveles de entrada.

## Flujo de Senal

Las senales entran por `in_1` e `in_2`; `algo_cv` mueve el algoritmo y `timbre_cv` el parametro. Salidas `out` y `aux` (audio).

## Consejos

- Con `level_2` a cero el crossfade deja pasar `in_1` limpio.
- El algoritmo de anillo brilla mas con entradas de distinta frecuencia.
- Mueve `algorithm` con CV lento para barridos entre caracteres.

## Nota Ksoloti

`desktop_only`: cinco algoritmos de Warps adaptados a `float`; el resto de algoritmos del original no se incluyen. `algorithm` se interpola de forma continua.
