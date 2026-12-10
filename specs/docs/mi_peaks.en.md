# MI Peaks - Ksoloti Desktop

## Summary

Dual modulation processor with `Envelope`, `LFO`, `Tap LFO`, `Drum` modes; `mode`, `p1_a`, `p1_b`, `p2_a`, `p2_b`.

## Signal Flow

Inputs `trig_1`, `trig_2`. Outputs `out_1`, `out_2`. Two independent channels.

## Tips

- Envelope: `pN_a` attack, `pN_b` release.
- LFO/Tap LFO: `pN_a` rate, `pN_b` shape; Tap LFO restarts on trigger.
- Drum: `pN_a` freq, `pN_b` tone/decay.

## Ksoloti Note

`desktop_only`, MIT adaptation of Peaks; no GPL tests, binary data, or STM32 dependencies.
