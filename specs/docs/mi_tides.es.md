# MI Tides · Ksoloti Desktop

## Resumen

Generador de pendientes de cuatro salidas (unipolar, bipolar, invertida y desplazada) con modos AD, AR y ciclo, curvas y suavizado.

## Flujo de Senal

`trig` dispara o abre la pendiente, `clock` reengancha el ciclo y `freq_cv` modula la velocidad. Las salidas `out_1` a `out_4` son CV.

## Consejos

- En modo Loop usa `frequency` y `range` para ir de LFO lento a audio.
- `shape` dobla la curva y `slope` mueve la subida frente a la bajada.
- `shift` desplaza la fase de `out_4`: sirve como segunda envolvente retrasada.

## Nota Ksoloti

`desktop_only`: Tides 2 en version de pendiente unica con cuatro tomas; `range` fija la base de frecuencia (0,1 a 20 Hz) y `frequency` la desplaza +-5 octavas.
