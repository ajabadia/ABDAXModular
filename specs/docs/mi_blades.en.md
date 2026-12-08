# MI Blades - Ksoloti Desktop

## Summary

Dual SVF morphing between low-pass, band-pass and high-pass, with drive, wavefolder, crossfade and dual routing.

## Signal Flow

Audio into `in_1`/`in_2`; `v_oct`, `freq_cv`, `res_cv` and `morph_cv` modulate cutoff, resonance and morph. Outputs `out_1`, `out_2`.

## Tips

- Sweep `morph`: low-pass first, band-pass in the middle and high-pass at the end.
- `fold` folds the signal before `drive` shaping.
- `crossfade` blends both filters; `mode` chooses Dual, Series or Parallel.

## Ksoloti Note

`desktop_only`: per-voice dual TPT SVF; no equivalent Ksoloti object.
