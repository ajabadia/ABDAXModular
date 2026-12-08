# MI Warps · Ksoloti Desktop

## Summary

Cross-modulator with five algorithms in Warps order (crossfade, wavefold, analog ring, digital ring and bitwise XOR) blended by `algorithm` and its CV, with input levels.

## Signal Flow

Signals enter through `in_1` and `in_2`; `algo_cv` moves the algorithm and `timbre_cv` the parameter. Outputs `out` and `aux` (audio).

## Tips

- With `level_2` at zero the crossfade passes `in_1` untouched.
- The ring algorithm shines more with inputs at different frequencies.
- Sweep `algorithm` with slow CV for morphing characters.

## Ksoloti Note

`desktop_only`: five Warps algorithms adapted to `float`; the remaining algorithms of the original are not included. `algorithm` is interpolated continuously.
