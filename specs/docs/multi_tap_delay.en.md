# multi_tap_delay - Ksoloti Desktop

## Summary

Single delay line with four independent taps up to two seconds, global feedback, and wet/dry mix output.

## Signal Flow

Processes `in` with `fb_cv` and `time_1`..`time_4` into `out_1`..`out_4` and `mix`.

## Tips

- Use `out_1`..`out_4` individually to process each repeat separately.
- Modulate `feedback` via `fb_cv` for rhythmic echo tails.
- The `mix` output blends all four taps with dry audio via `mix`.
