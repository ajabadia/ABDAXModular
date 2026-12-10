# hilbert - Ksoloti Desktop

## Resumen

Transformador de Hilbert de 12 polos en cuadratura para obtener senales desfasadas 90 grados en todo el rango audible.

## Flujo de Senal

Recibe audio en `in` y entrega salidas en cuadratura `re` (0 grados) e `im` (90 grados).

## Consejos

- Combina `re` e `im` con complex_mod para desplazamiento de frecuencia SSB.
- Usa `re` e `im` en estereo para ampliar la imagen espacial.
- No requiere ajuste de parametros para funcionar.
