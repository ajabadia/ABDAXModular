# Envolvente CZ 8

Envolvente de ocho etapas al estilo CZ. Cada etapa tiene su velocidad y su nivel, y dos ajustes deciden donde se queda la nota y donde acaba el recorrido.

## Puertos

- `gate`: compuerta del teclado; al soltarla arranca la liberacion.
- `retrig`: pulso que reinicia la envolvente sin soltar la tecla.
- `out`: nivel de envolvente entre 0 y 1.

## Parametros

- `rate1` a `rate8`: velocidad de cada etapa, de lenta a rapida.
- `level1` a `level8`: nivel al que llega cada etapa.
- `sustain`: etapa donde la envolvente espera mientras la tecla esta pulsada; en -1 no hay sostenido.
- `end`: ultima etapa del recorrido.

## Notas

La curva de tiempos reproduce la conversion del chip CZ: el mando de velocidad se convierte en exponente y mantisa antes de calcular los segundos. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/cz_env8`.
