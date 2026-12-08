# MI Streams - Ksoloti Desktop

## Resumen

Procesador dinamico dual con modos Envelope, Vactrol LPG, Follower y Compressor; controles `shape`, `mod`, `level`.

## Flujo de Senal

Audio `in_1`/`in_2`; excitacion `excite_1`/`excite_2`; salidas `out_1`, `out_2`.

## Consejos

- `shape` cambia ataque/release; `mod` fija profundidad o ratio; `level` ajusta nivel.
- En Compressor, `excite_1` puede servir como detector externo.
- Prueba Vactrol con `excite_1` lento para abrir/cerrar la puerta.

## Nota Ksoloti

`desktop_only`: dos canales por voz, memoria fija y sin asignaciones en `process()`.
