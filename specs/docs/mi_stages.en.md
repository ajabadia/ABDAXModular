# MI Stages - Ksoloti Desktop

## Summary

Up to six-segment ramp, step or hold generator with `shape`, `level`, `time`, Gate, Trigger and Loop modes.

## Signal Flow

`gate`/`trig` start; `cv` modulates value and `level` scales; per-segment outputs `out_1`..`out_6`.

## Tips

- `segments` trims the chain from 1 to 6; `type_1`, `type_6` chooses Ramp, Step or Hold per segment.
- `shape` curves ramps; `time` sets total duration.
- Loop runs continuously; Gate follows the gate; Trigger fires once.

## Ksoloti Note

`desktop_only`: per-voice CV implementation inspired by Stages; no `.axp`.
