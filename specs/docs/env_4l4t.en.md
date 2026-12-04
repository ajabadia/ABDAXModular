# Envelope 4L4T

Free bipolar four-level, four-time envelope inspired by the Hartmann Neuron. Draws contours that rise and fall several times, rhythmic or unpredictable.

## Ports

- `gate`: main gate.
- `trig`: retrigger.
- `out`: CV output.

## Parameters

- `level1` to `level4`: bipolar level of each segment.
- `time1` to `time4`: duration of each segment.
- `repeat`: returns to the first level at the end.

## Notes

The output is bipolar CV and Repeat turns the envelope into a continuous four-segment cycle, useful as a complex LFO. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/env_4l4t` object.
