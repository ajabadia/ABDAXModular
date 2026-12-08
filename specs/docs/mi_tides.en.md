# MI Tides · Ksoloti Desktop

## Summary

Quad slope generator with four outputs (unipolar, bipolar, inverted and shifted) and AD, AR and looping modes, curves and smoothing.

## Signal Flow

`trig` fires or opens the slope, `clock` resyncs the loop and `freq_cv` modulates the speed. Outputs `out_1` to `out_4` are CV.

## Tips

- In Loop mode use `frequency` and `range` to go from slow LFO to audio.
- `shape` bends the curve and `slope` moves the rise against the fall.
- `shift` offsets the phase of `out_4`: use it as a delayed second envelope.

## Ksoloti Note

`desktop_only`: Tides 2 as a single slope engine with four taps; `range` sets the frequency base (0.1 to 20 Hz) and `frequency` shifts it +-5 octaves.
