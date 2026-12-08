# Brds Struck Bell · Ksoloti Portable

## Summary

Portable: Eleven inharmonic partials with their own amplitudes and decays. `strike` excites them, `timbre` lengthens the decay and `color` detunes even partials against odd ones.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Timbre CV into `timbre` (0-127, short to long decay).
- Colour CV into `color` (0-127, even/odd detune).
- Gate into `strike`: every rising edge strikes the bell.
- Output `wave` (bipolar audio).

## Tips

- At maximum `timbre` the bell barely loses energy: useful for drones.
- Move `color` to go from a clean bell to struck metal.
- Trigger `strike` from a gate and let the decay do the rest.

## Ksoloti Note

- `portable`: the `osc/brds/struckbell` object exports from Ksoloti 1.1.0 with the same sound.
- Per-voice state is eleven phases, eleven amplitudes and their decay; no tables or dynamic buffers.
