# Brds Struck Bell · Ksoloti Portátil

## Resumen

Portatil: Once parciales inarmonicos con amplitudes y decaimientos propios. `strike` los excita, `timbre` alarga el decaimiento y `color` desafina los parciales pares frente a los impares.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de timbre al inlet `timbre` (0-127, decaimiento corto a largo).
- CV de color al inlet `color` (0-127, desafinado par/impar).
- Compuerta al inlet `strike`: cada subida golpea la campana.
- Salida `wave` (audio bipolar).

## Consejos

- Con `timbre` al maximo la campana casi no pierde energia: util para drones.
- Mueve `color` para pasar de campana limpia a metal golpeado.
- Dispara `strike` desde una compuerta y deja que el decaimiento haga el resto.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/struckbell` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- El estado por voz son once fases, once amplitudes y su decaimiento; no hay tablas ni buffers dinamicos.
