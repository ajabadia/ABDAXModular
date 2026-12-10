# MI Edges - Ksoloti Desktop

## Summary

Four original MIT 8-bit chiptune voices: variable pulse, quantized triangle, short-period LFSR, `v_oct_1..4`, `level_1..4`.

## Signal Flow

Inputs `v_oct_1`, `v_oct_2`, `v_oct_3`, `v_oct_4`. `pw_1`, `pw_2`, `tri_bits`, `lfsr_mode`, `level_1`, `level_2`, `level_3`, `level_4`. Outputs `out`, `aux`.

## Tips

- `pw_1`/`pw_2` set pulse width; `tri_bits` reduces triangle resolution `1..4`.
- `lfsr_mode` selects short period `15/255`.
- Unconnected `v_oct_N` inputs follow `v_oct_1`; `out` mixes and `aux` provides alternate output.

## Ksoloti Note

Original **MIT** implementation; no GPL v3 code or tables from edges. No binary data.
