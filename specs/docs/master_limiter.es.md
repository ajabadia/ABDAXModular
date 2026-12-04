# Limitador de Seguridad

Limitador estereo brickwall de cero latencia que protege la mezcla y las cadenas de efectos. Sujeta los picos con una rodilla suave para que no aparezca clipping duro.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio limitado.

## Parametros

- `ceiling`: techo en dBFS.
- `release`: recuperacion de la envolvente.
- `enabled`: compara contra bypass.

## Notas

Colocalo al final del rack y baja `ceiling` hasta que la mezcla deje de saturar el convertidor. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/master_limiter`.
