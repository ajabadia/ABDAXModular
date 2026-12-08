# Brds VOSIM · Ksoloti Portátil

## Resumen

Portatil: Dos formantes sinusoidales cuya frecuencia sube con `timbre` y `color`, multiplicados por una ventana de campana que se cierra en cada periodo. `sync` reinicia el periodo y los formantes.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de timbre al inlet `timbre` (0-127, frecuencia del primer formante).
- CV de color al inlet `color` (0-127, frecuencia del segundo formante).
- Audio de sincronia al inlet `sync`: cada flanco reinicia el periodo.
- Salida `wave` (audio bipolar).

## Consejos

- Timbre y color bajos dan un tono hueco; subelos para voces sinteticas.
- Modula `timbre` con un LFO lento para formantes que respiran.
- Usa `sync` desde otro oscilador para fijar el periodo y crear coros.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/vosim` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- El estado por voz son la fase del periodo y las dos fases de formante; el DSP es solo aritmetica de senos.
