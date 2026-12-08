# MI Stages - Ksoloti Desktop

## Resumen

Generador multisegmento de hasta seis tramos rampa, step o hold, con curva `shape`, `level`, `time`, modos Gate, Trigger y Loop.

## Flujo de Senal

`gate`/`trig` inician; `cv` modula el valor y `level` escala; salidas por segmento `out_1`..`out_6`.

## Consejos

- `segments` recorta la cadena de 1 a 6; `type_1`, `type_6` elige Ramp, Step o Hold por tramo.
- `shape` curva las rampas; `time` fija la duracion total.
- En Loop el ciclo corre; en Gate sigue la puerta; en Trigger se dispara una vez.

## Nota Ksoloti

`desktop_only`: implementacion CV por voz inspirada en Stages; no emite `.axp`.
