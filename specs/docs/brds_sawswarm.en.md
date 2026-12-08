# Brds Saw Swarm · Ksoloti Portable

## Summary

Portable: Seven stacked sawtooth oscillators. `timbre` opens the detune quadratically, `color` moves a state-variable high-pass around the fundamental and `strike` reshuffles all seven phases.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Timbre CV into `timbre` (0-127, spread of the seven saws).
- Colour CV into `color` (0-127, low cut around the fundamental).
- Audio-rate sync into `sync`: every rising edge restarts the phases.
- Gate into `strike`: every rising edge reshuffles the phases.
- Output `wave` (bipolar audio).

## Tips

- Raise `timbre` to widen the swarm; at 0 all seven saws play in unison.
- Low `color` keeps the body; high values leave only the bright edge.
- Fire `strike` from a short envelope for a chord-like attack.

## Ksoloti Note

- `portable`: the `osc/brds/sawswarm` object exports from Ksoloti 1.1.0 with the same sound.
- Per-voice state is seven phases plus the state-variable filter; no buffers or allocations inside `process()`.
