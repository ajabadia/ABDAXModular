# MI Marbles · Ksoloti Desktop

## Summary

Musical random generator with a 32-value DEJA VU register, `spread` range, `bias` skew and `steps` quantization; random triggers appear on `t_out`.

## Signal Flow

The clock arrives on `clock` or runs internally at `rate`; every step updates `x_out` (stepped) and `y_out` (smoothed) and may fire `t_out`.

## Tips

- High `deja_vu` repeats the register and turns chance into a recognisable sequence.
- `spread` at zero leaves a fixed value near `bias`: handy for calibration.
- Raise `steps` to quantize `x_out` and `y_out` into a few musical levels.

## Ksoloti Note

`desktop_only`: adapts the DEJA VU register and the Marbles distribution; `steps` quantizes to 1-24 levels. The `t_out` trigger depends on `spread` because the manifest exposes no probability control.
