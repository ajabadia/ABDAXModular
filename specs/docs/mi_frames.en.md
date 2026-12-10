# MI Frames - Ksoloti Desktop

## Summary

Four-channel morphing mixer and keyframe generator with eight internal waypoints, `frame`, `modulation`, `shift`, `ch_1..ch_4`.

## Signal Flow

`in_1..in_4`, `frame_cv`. `frame`, `modulation`, `shift`, `ch_1`, `ch_2`, `ch_3`, `ch_4`. Outputs `out_1..out_4`, `mix`.

## Tips

- Sweep `frame` to interpolate keyframes; `frame_cv` adds external control.
- `modulation` adds internal LFO; `shift` moves frame/keyframe position.
- `ch_N` trims each channel; `mix` returns normalized sum.

## Ksoloti Note

`desktop_only`, MIT. Original fixed keyframes; no STM32 dependencies.
