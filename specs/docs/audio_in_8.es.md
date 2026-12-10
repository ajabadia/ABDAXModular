# ABD Audio In 8 - Ksoloti Desktop

## Resumen

Entrada de audio multicanal de hasta 8 canales con ganancia comun `gain`.

## Flujo de Senal

Salidas `out_1..out_8`. En interfaces o DAW multisalida entrega 8 canales discretos; en hosts estereo entrega canales 1 y 2 y silencia 3..8.

## Consejos

- Ajusta `gain` segun el nivel de tu interfaz de audio.
- Si abres el patch en web o host estereo, los canales 3..8 quedan en silencio.
- Modulo `desktop_only` para routing multicanal.
