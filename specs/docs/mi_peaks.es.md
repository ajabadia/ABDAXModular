# MI Peaks - Ksoloti Desktop

## Resumen

Procesador modulador dual con modos `Envelope`, `LFO`, `Tap LFO`, `Drum`; `mode`, `p1_a`, `p1_b`, `p2_a`, `p2_b`.

## Flujo de Senal

Entradas `trig_1`, `trig_2`. Salidas `out_1`, `out_2`. Dos canales independientes.

## Consejos

- Envelope: `pN_a` attack, `pN_b` release.
- LFO/Tap LFO: `pN_a` rate, `pN_b` shape; Tap LFO reinicia por trigger.
- Drum: `pN_a` freq, `pN_b` tone/decay.

## Nota Ksoloti

`desktop_only`, adaptado bajo MIT a Peaks; no se copian tests GPL, datos binarios ni dependencias STM32.
