# Rngs Reverb · Ksoloti Portátil

## Resumen

Portatil: Topologia Dattorro/Griesinger: cuatro allpass difunden la entrada y dos ramas con delays largos, allpass y filtro de bucle construyen la cola. `amount` mezcla seco y humedo.

## Flujo de Senal

- Audio izquierdo al inlet `in_l`.
- Audio derecho al inlet `in_r`.
- Salida izquierda del outlet `out_l`.
- Salida derecha del outlet `out_r`.

## Consejos

- Empieza con `amount` en 0.3 y `time` en 0.5 para una sala sutil.
- Sube `diffusion` para una cola mas densa; bajala para espacios mas definidos.
- `lowpass` bajo oscurece la cola: ideal para pads sin emborronar los agudos.

## Nota Ksoloti

- `portable`: el objeto `fx/rngs/reverb` se exporta desde Ksoloti 1.1.0 con el mismo sonido.
- El motor es unico y compartido (como un efecto de rack): los diez delays viven en arrays fijos y no se reserva memoria al procesar.
