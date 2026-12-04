# CZ Envelope 8

Eight-stage envelope in the CZ style. Every stage has its own speed and level, and two settings decide where the note waits and where the run ends.

## Ports

- `gate`: keyboard gate; releasing it starts the release.
- `retrig`: pulse that restarts the envelope without releasing the key.
- `out`: envelope level between 0 and 1.

## Parameters

- `rate1` to `rate8`: speed of each stage, from slow to fast.
- `level1` to `level8`: level each stage reaches.
- `sustain`: stage where the envelope waits while the key is held; -1 means no sustain.
- `end`: last stage of the run.

## Notes

The timing curve reproduces the CZ chip conversion: the speed control becomes exponent and mantissa before the seconds are computed. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/cz_env8` object.
