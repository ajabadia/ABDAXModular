# Combulador Estereo

Red de dos filtros comb cruzados que aporta resonancias metalicas, cuerpos de cuerda y coloraciones de sala sin necesidad de LFO. Un recurso excelente para transformar ruido o transitorios en tono.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio procesado.

## Parametros

- `mix`: cantidad de red comb en la salida.
- `delay_l`, `delay_r`: tiempo de cada comb, de 1 a 50 ms; define la altura de la resonancia.
- `feedback`: realimentacion cruzada entre canales; alarga la cola.
- `damping`: filtra la realimentacion para oscurecer las repeticiones.

## Notas

Ajusta `delay_l` y `delay_r` a intervalos musicales para obtener acordes resonantes. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/combulator`.
