# Brds FM · Ksoloti Portable

## Summary

Portable: A sine carrier modulated by a second operator. `timbre` sets the depth (index) and `color` sets the modulator ratio: 1x at the centre and roughly 0.025x to 40x at the extremes.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Index CV into `timbre` (0-127, FM depth).
- Ratio CV into `color` (0-127, modulator frequency).
- Output `wave` (bipolar audio).

## Tips

- Start with `timbre` at 0 for a pure sine and raise it for bells and brass.
- `color` at the centre gives a 1:1 ratio; the extremes reach ~40:1 or ~1:40.
- Automate `timbre` with an envelope for bright attacks that settle.

## Ksoloti Note

- `portable`: the `osc/brds/fm` object exports from Ksoloti 1.1.0 with the same sound.
- Per-voice state is the two operator phases. Feedback is not part of this object: it lives in `brds_struckbell`.
