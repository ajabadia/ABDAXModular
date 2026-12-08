# Brds Plucked · Ksoloti Portable

## Summary

Portable: Three overlapping Karplus-Strong strings, like Braids' PLUK. `strike` excites a fresh string with noise shaped by the pluck position (`color`), `pitch` sets the length (one octave above the note) and `timbre` the sustain and brightness.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Timbre CV into `timbre` (0-127, sustain and brightness: low damps and mutes, high rings long).
- Colour CV into `color` (0-127, pluck position).
- Gate into `strike`: every rising edge plucks the string.
- Output `wave` (bipolar audio).

## Tips

- High `timbre` leaves long, bright strings; low values mute them quickly.
- Move `color` to shift the pluck point and the nasal colour.
- Each `strike` takes the next of the three strings, so fast repeats overlap.

## Ksoloti Note

- `portable`: the `osc/brds/plucked` object exports from Ksoloti 1.1.0 with the same character.
- Each voice keeps three 1024-sample lines (one per string) and an oversampled cursor; nothing is allocated inside `process()`.
- Deliberate deviation: every `strike` clears the line before exciting it. The original keeps the previous hit's samples outside the excited region; here the attack does not depend on the previous three hits.
