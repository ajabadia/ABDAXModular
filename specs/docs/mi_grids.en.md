# MI Grids · Ksoloti Desktop

## Summary

Three-track sequencer with Grids' pattern map: `x` and `y` interpolate between 25 pattern nodes generated from this project's own rules, `chaos` sets the per-bar random perturbation and each track fires according to its density.

## Signal Flow

The pulse enters on `clock` or runs internally at eighths of a beat; `reset` returns to step zero. Outputs `trig_1` to `trig_3` and `accent`.

## Tips

- With `dens_1` at zero that track goes silent: use the densities as a rhythmic mix.
- Move `x` and `y` slowly to travel through different patterns without changing the tempo.
- `accent` rises on the map's strong steps (high level): handy to open a VCA. On the hat the ladder follows metric weight and accents 2, 4, 6, 8 or 10 of its 32 steps depending on `x`, never marking half a bar.
- The kick accents the first hit of every cell, and the cell shrinks with `x`: 16, 8, 4 and 2 steps, with the last column back on 4 steps (quarters), so it accents 2, 4, 6, 8 and 8 of its 32.
- `accent` is the union of the three tracks: kick, snare and hat accents add up into a single per-step CV. Its ceiling is 15 of 32 steps so it never sits high for half a bar, and per node it accents between 12.5 % and 46.9 % of the steps (4 to 15 of 32).

## Ksoloti Note

`desktop_only`: there is no equivalent Ksoloti object. The DSP reproduces the Grids pattern generator: the 25 nodes of 96 bytes (`3` tracks x `32` steps) and the 5x5 `drum_map` table are generated at compile time from this project's own rhythm rules and blended bilinearly, with the per-bar perturbation and the generator's `~density` threshold. An external clock replaces the internal one (120 BPM, eight steps per beat) as soon as an edge arrives, like the firmware's `bpm<40` mode, and `accent` (`accent_out` in the DSP) is a per-step CV carrying the level of the strong step (`>192`) instead of the original per-track bit, now as the union of the three tracks: 4 to 15 of the 32 steps per node (12.5 % to 46.9 %), capped at 15 so it never covers half a bar. The patterns are original to this project (MIT, `Source/DSP/Modules/Wave28GridsPatterns.{h,cpp}`): no data is copied from the Grids firmware because its tables (`grids/resources/lookup_tables.py` and the `drum_map` of `grids/pattern_generator.cc`) are GPLv3-or-later, and copying them would relicense the whole binary. That is also why the values do not match the hardware: each node uses five levels (0, 12, 96, 190 and 255) against the firmware's 48. The hat accent ladder follows metric weight: it adds a pair of positions per column and accents 2, 4, 6, 8 and 10 of its 32 steps depending on `x`, from downbeats (0, 16) through halves (8, 24) and offbeats (4, 12, 20, 28) to 16ths, and never marks half a bar; ghosts on odd subdivisions never reach accent. The kick uses the same idea with cells of 16, 8, 4 and 2 steps that go back to 4 (quarters) in the last column, which gives 2, 4, 6, 8 and 8 accents. The topology (25 nodes of 3 tracks x 32 steps, 5x5 map blended bilinearly) and the density threshold are the generator's own.
