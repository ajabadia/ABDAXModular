# MI Beads - Ksoloti Desktop

## Summary

Stereo granular buffer inspired by Beads: Delay, Grain and Wave modes with freeze, pitch, size, density, texture, feedback and mix.

## Signal Flow

Inputs `in_l`, `in_r`, `trig`, `freeze`, `time_cv`, `pitch_cv`, `density_cv`. Outputs `out_l`, `out_r`.

## Tips

- `mode` changes behavior: Delay for echoes, Grain for clouds, Wave for wavetable scan.
- `freeze` holds the buffer; `trig` seeds grains in Grain mode.
- `density`/`size` control grain rate and length.

## Ksoloti Note

`desktop_only`, original MIT implementation. No GPL v3 code or proprietary tables.
