# DWGS Osc

Player for the sixty-four DW-8000 single-cycle waves, sampled from the original hardware. Each wave is one complete cycle, so the oscillator keeps the digital character of eighties pianos, bells and basses.

## Ports

- `pitch`: pitch in volts per octave.
- `wave_cv`: sweeps the selected wave for timbre moves.
- `out`: oscillator audio.

## Parameters

- `wave`: wave number, from SynSine1 to Voice4.
- `coarse`: transposition in semitones.
- `fine`: fine detune in cents.

## Notes

Playback interpolates within each wave's real length and normalises the output, without resampling to a fixed grid. The full bank does not fit in the hardware memory, so the module runs on desktop (VST3/Standalone).
