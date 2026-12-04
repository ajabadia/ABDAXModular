# Distorsion de Cabina

Distorsion asimetrica con resonador de cabina inspirada en el Korg MS2000. Da cuerpo de altavoz y un filo vocal a sintetizadores, pads y graves.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio distorsionado.

## Parametros

- `drive`: ganancia y cantidad de saturacion.
- `mix`: balance seco/humedo.

## Notas

Mantiene el estado de cada canal por separado, asi que el estereo no se colapsa. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/cabinet_dist`.
