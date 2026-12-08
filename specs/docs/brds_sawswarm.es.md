# Brds Saw Swarm · Ksoloti Portátil

## Resumen

Portatil: Siete osciladores de sierra apilados. `timbre` abre el detune de forma cuadratica, `color` mueve un paso alto de estado variable alrededor del fundamental y `strike` rebaraja las fases de las siete sierras.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de timbre al inlet `timbre` (0-127, detune de las siete sierras).
- CV de color al inlet `color` (0-127, corte de graves alrededor del fundamental).
- Audio de sincronia al inlet `sync`: cada flanco reinicia las fases.
- Compuerta al inlet `strike`: cada subida rebaraja las fases.
- Salida `wave` (audio bipolar).

## Consejos

- Sube `timbre` para ensanchar el coro; en 0 las siete sierras suenan al unisono.
- Con `color` bajo se conserva el cuerpo; alto deja solo el filo brillante.
- Dispara `strike` con una envolvente corta para un ataque tipo acorde.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/sawswarm` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- El estado por voz son siete fases y el filtro de estado variable; no hay buffers ni asignaciones en `process()`.
