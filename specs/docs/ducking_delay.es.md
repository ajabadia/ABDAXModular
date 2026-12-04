# Ducking Delay

Delay dinamico inspirado en el TC Electronic 2290: el eco se aparta solo cuando la fuente principal supera el umbral. Perfecto para voces y solos que necesitan espacio sin perder la cola.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio con eco.

## Parametros

- `time`, `feedback`: tiempo y repeticiones.
- `threshold`, `ratio`: sensibilidad y profundidad del ducking.
- `mix`: balance seco/humedo.

## Notas

Con `threshold` bajo el eco casi no se oye mientras suena la fuente y reaparece en los silencios. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/ducking_delay`.
