# Rngs Reverb · Ksoloti Portable

## Summary

Portable: Dattorro/Griesinger topology: four allpasses diffuse the input, and two long-delay branches with allpasses and loop filtering build the tail. `amount` blends dry and wet.

## Signal Flow

- Left audio into `in_l`.
- Right audio into `in_r`.
- Left output from `out_l`.
- Right output from `out_r`.

## Tips

- Start with `amount` at 0.3 and `time` at 0.5 for a subtle room.
- Raise `diffusion` for a denser tail; lower it for more defined spaces.
- Low `lowpass` darkens the tail: ideal for pads without smearing highs.

## Ksoloti Note

- `portable`: the `fx/rngs/reverb` object exports from Ksoloti 1.1.0 with the same sound.
- The engine is single and shared (like a rack effect): the ten delays live in fixed arrays and nothing allocates while processing.
