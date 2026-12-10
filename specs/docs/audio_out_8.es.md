# ABD Audio Out 8 - Ksoloti Desktop

## Resumen

Salida maestra multicanal de hasta 8 canales con `level` y `limiter` suave.

## Flujo de Senal

Entradas `in_1..in_8`. En interfaces o VST multisalida enruta cada canal a su salida fisica; en hosts estereo mezcla automaticamente impares a L y pares a R.

## Consejos

- Conserva las 8 conexiones discretas aunque trabajes temporalmente en estereo.
- Activa `limiter` para proteger los picos cuando varios canales se suman a L/R.
- Usa `audio_out` estandar si el patch solo necesita estereo portable.
