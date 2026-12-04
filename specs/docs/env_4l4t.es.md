# Envolvente 4L4T

Envolvente libre bipolar de cuatro niveles y cuatro tiempos, inspirada en el Hartmann Neuron. Dibuja contornos que suben y bajan varias veces, ritmicos o imprevisibles.

## Puertos

- `gate`: compuerta principal.
- `trig`: redisparo.
- `out`: CV de salida.

## Parametros

- `level1` a `level4`: niveles bipolares de cada tramo.
- `time1` a `time4`: duracion de cada tramo.
- `repeat`: vuelve al primer nivel al terminar.

## Notas

La salida es CV bipolar y el modo Repeat convierte la envolvente en un ciclo continuo de cuatro tramos, util como LFO complejo. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/env_4l4t`.
