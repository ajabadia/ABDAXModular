# Brds VOSIM · Ksoloti Portable

## Summary

Portable: Two sine formants whose frequency rises with `timbre` and `color`, multiplied by a bell window that closes every period. `sync` restarts the period and the formants.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Timbre CV into `timbre` (0-127, first formant frequency).
- Colour CV into `color` (0-127, second formant frequency).
- Audio-rate sync into `sync`: every rising edge restarts the period.
- Output `wave` (bipolar audio).

## Tips

- Low timbre and colour give a hollow tone; raise them for synthetic vowels.
- Modulate `timbre` with a slow LFO for breathing formants.
- Drive `sync` from another oscillator to lock the period and build choruses.

## Ksoloti Note

- `portable`: the `osc/brds/vosim` object exports from Ksoloti 1.1.0 with the same sound.
- Per-voice state is the period phase plus the two formant phases; the DSP is pure sine arithmetic.
