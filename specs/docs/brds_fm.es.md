# Brds FM · Ksoloti Portátil

## Resumen

Portatil: Una portadora sinusoidal modulada por un segundo operador. `timbre` fija la profundidad (indice) y `color` la relacion de frecuencia del modulador: 1x en el centro y de ~0.025x a ~40x en los extremos.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de indice al inlet `timbre` (0-127, profundidad de la FM).
- CV de relacion al inlet `color` (0-127, frecuencia del modulador).
- Salida `wave` (audio bipolar).

## Consejos

- Empieza con `timbre` en 0 para un seno puro y sube para campanas y metales.
- `color` en el centro da ratio 1:1; hacia los extremos llega a ~40:1 o ~1:40.
- Automatiza `timbre` con una envolvente para ataques brillantes que se apagan.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/fm` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- El estado por voz son las dos fases de operador. El feedback no forma parte de este objeto: vive en `brds_struckbell`.
