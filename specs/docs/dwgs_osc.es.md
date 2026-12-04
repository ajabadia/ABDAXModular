# Oscilador DWGS

Reproductor de las sesenta y cuatro ondas de ciclo unico del DW-8000, muestreadas del hardware original. Cada onda es una forma completa de un ciclo, asi que el oscilador conserva el caracter digital de pianos, metales y bajos de los ochenta.

## Puertos

- `pitch`: afinacion en voltios por octava.
- `wave_cv`: desplaza la onda seleccionada para barridos de timbre.
- `out`: audio del oscilador.

## Parametros

- `wave`: numero de onda, de SynSine1 a Voice4.
- `coarse`: transposicion en semitonos.
- `fine`: desafinado fino en cents.

## Notas

La lectura interpola dentro de la longitud real de cada onda y normaliza la salida, sin resamplear a una rejilla fija. El banco completo no cabe en la memoria del hardware, asi que el modulo corre en escritorio (VST3/Standalone).
