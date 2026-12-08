# MI Marbles · Ksoloti Desktop

## Resumen

Generador aleatorio musical con registro DEJA VU de 32 valores, reparto por `spread`, sesgo por `bias` y cuantizacion de `steps`; disparo aleatorio en `t_out`.

## Flujo de Senal

El reloj entra por `clock` o corre interno segun `rate`; cada paso actualiza `x_out` (escalonado) e `y_out` (suavizado) y puede disparar `t_out`.

## Consejos

- `deja_vu` alto repite el registro y convierte el azar en una secuencia reconocible.
- `spread` a cero deja un valor fijo cerca de `bias`: util para calibrar.
- Sube `steps` para cuantizar `x_out` e `y_out` a pocos peldaños musicales.

## Nota Ksoloti

`desktop_only`: adapta el registro DEJA VU y el reparto de Marbles; `steps` cuantiza a 1-24 niveles. El disparo de `t_out` depende de `spread` porque el manifiesto no expone probabilidad propia.
