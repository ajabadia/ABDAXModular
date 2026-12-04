# Secuencia Mod 16

Secuenciador de modulacion de dieciseis pasos pensado para mover parametros, no notas. Sigue el tempo del rack, puede ir hacia delante, atras, en rebote o al azar, y sus pasos pueden ser escalones o deslizamientos.

## Puertos

- `reset`: pulso que devuelve la secuencia al primer paso.
- `cv`: salida de modulacion entre 0 y 1.

## Parametros

- `step1` a `step16`: valor de cada paso.
- `length`: numero de pasos activos.
- `mode`: sentido del recorrido.
- `motion`: paso firme o deslizado.
- `rate`: figura musical de cada paso, de 1/48 a 1/1.

## Notas

El reloj interno toma el tempo del rack, asi que no necesita cable de reloj. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/mod_seq_16`.
