# MI Ripples · Ksoloti Desktop

## Summary

Liquid-style OTA filter with 2-pole and 4-pole outputs, self-oscillating resonance and input saturation through `drive`.

## Signal Flow

The signal enters on `in`; `v_oct` and `cutoff_cv` add octaves to the cutoff and `res_cv` moves the resonance. Outputs `out_lp4`, `out_lp2` and `out_bp`.

## Tips

- `out_lp2` keeps more highs than `out_lp4` at the same cutoff.
- Push `resonance` near the end to hear the ladder self-oscillate.
- `drive` saturates before the filter: it adds weight without raising the output level.

## Ksoloti Note

`desktop_only`: four-pole ladder with tanh saturation and 2x oversampling; resonance is capped at 3.9 so it cannot blow up. `out_bp` is derived from the 2-pole and 4-pole taps.
