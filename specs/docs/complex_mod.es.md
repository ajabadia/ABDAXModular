# complex_mod - Ksoloti Desktop

## Resumen

Multiplicador complejo de cuatro cuadrantes pensado para modulacion de banda lateral unica (SSB) y rotacion espectral.

## Flujo de Senal

Multiplica los pares complejos `a_re`/`a_im` y `b_re`/`b_im` escalados por `gain` hacia `re` e `im`.

## Consejos

- Conecta un par Hilbert en `a_re`/`a_im` y una cuadratura de seno/coseno en `b_re`/`b_im`.
- La salida `re` entrega la suma/diferencia desplazada sin portadora.
- Ajusta `gain` para compensar el nivel de salida.
