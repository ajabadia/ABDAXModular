# MI Grids · Ksoloti Desktop

## Resumen

Secuenciador de tres pistas con el mapa de patrones de Grids: `x` e `y` interpolan entre 25 nodos de patron generados por reglas propias, `chaos` fija la perturbacion aleatoria de cada compas y cada pista dispara segun su densidad.

## Flujo de Senal

El pulso entra por `clock` o corre interno a negras/8; `reset` vuelve al paso cero. Salidas `trig_1` a `trig_3` y `accent`.

## Consejos

- Con `dens_1` a cero esa pista calla: usa las densidades como mezcla ritmica.
- Mueve `x` e `y` despacio para recorrer patrones distintos sin cambiar el tempo.
- `accent` se eleva en los pasos fuertes del mapa (nivel alto): util para abrir un VCA. En el charles la escalera sigue el peso metrico y acentua 2, 4, 6, 8 o 10 de sus 32 pasos segun `x`, sin llegar nunca a medio compas.
- El bombo acentua el primer golpe de cada celula y la celula se acorta con `x`: 16, 8, 4 y 2 pasos, con la ultima columna de vuelta a 4 pasos (negras), asi que acentua 2, 4, 6, 8 y 8 de sus 32.
- `accent` es la union de las tres pistas: los acentos del bombo, la caja y el charles se suman en un solo CV por paso. Su techo es 15 de 32 pasos para no quedarse alto medio compas, y por nodo acentua entre el 12,5 % y el 46,9 % de los pasos (4 a 15 de 32).

## Nota Ksoloti

`desktop_only`: no existe objeto Ksoloti equivalente. El DSP reproduce el generador de patrones de Grids: los 25 nodos de 96 bytes (`3` pistas x `32` pasos) y la tabla `drum_map` 5x5 se generan en tiempo de compilacion con reglas ritmicas propias y se interpolan de forma bilineal, con la perturbacion por compas y el umbral `~densidad` del generador. El reloj externo sustituye al interno (120 BPM, ocho pasos por negra) en cuanto llega un flanco, como el modo `bpm<40` del firmware, y `accent` (`accent_out` en el DSP) es un CV por paso con el nivel del paso fuerte (`>192`) en lugar del bit por pista original, ya como union de las tres pistas: entre 4 y 15 de los 32 pasos segun el nodo (12,5 % a 46,9 %), con techo de 15 para no cubrir medio compas. Los patrones son originales de este proyecto (MIT, `Source/DSP/Modules/Wave28GridsPatterns.{h,cpp}`): no se copia ningun dato de Grids porque sus tablas (`grids/resources/lookup_tables.py` y el `drum_map` de `grids/pattern_generator.cc`) son GPLv3-or-later y copiarlas obligaria a relicenciar todo el binario. Por eso los valores tampoco coinciden con el hardware: cada nodo usa cinco niveles (0, 12, 96, 190 y 255) frente a los 48 del firmware. La escalera de acento del charles sigue el peso metrico: suma un par de posiciones por columna y acentua 2, 4, 6, 8 y 10 pasos de 32 segun `x`, de negras (0, 16) a medios (8, 24), contratiempos (4, 12, 20, 28) y 16avos, sin llegar nunca a marcar medio compas; los fantasmas de las subdivisiones impares no suben a acento. El bombo usa la misma idea con celdas de 16, 8, 4 y 2 pasos que vuelven a 4 (negras) en la ultima columna, lo que da 2, 4, 6, 8 y 8 acentos. La topologia (25 nodos de 3 pistas x 32 pasos, mapa 5x5 interpolado de forma bilineal) y el umbral de densidad si son los del generador original.
