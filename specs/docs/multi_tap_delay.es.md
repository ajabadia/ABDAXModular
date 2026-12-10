# multi_tap_delay - Ksoloti Desktop

## Resumen

Linea de retardo unica con cuatro taps independientes de hasta dos segundos, realimentacion global y salida de mezcla.

## Flujo de Senal

Recibe audio en `in` y modulacion en `fb_cv` con `time_1`..`time_4` hacia `out_1`..`out_4` y `mix`.

## Consejos

- Usa `out_1`..`out_4` por separado para procesar cada repeticion distinto.
- Ajusta `feedback` con `fb_cv` para estelas ritmicas largas.
- La salida `mix` suma los cuatro taps con la senal seca segun `mix`.
