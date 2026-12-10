# MI Frames - Ksoloti Desktop

## Resumen

Mixer morphing y generador keyframes de cuatro canales con ocho waypoints internos, `frame`, `modulation`, `shift`, `ch_1..ch_4`.

## Flujo de Senal

`in_1..in_4`, `frame_cv`. `frame`, `modulation`, `shift`, `ch_1`, `ch_2`, `ch_3`, `ch_4`. Salidas `out_1..out_4`, `mix`.

## Consejos

- Recorre `frame` para interpolar entre keyframes; `frame_cv` suma control externo.
- `modulation` anade LFO interno; `shift` desplaza la posicion/keyframe.
- Los `ch_N` recortan cada canal; `mix` contiene la suma normalizada.

## Nota Ksoloti

`desktop_only`, MIT. Tablas keyframes sinteticas propias; sin dependencias STM32.
