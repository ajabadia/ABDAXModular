# MI Streams - Ksoloti Desktop

## Summary

Dual dynamics processor with Envelope, Vactrol LPG, Follower and Compressor modes; `shape`, `mod`, `level` controls.

## Signal Flow

Audio `in_1`/`in_2`; excitation `excite_1`/`excite_2`; outputs `out_1`, `out_2`.

## Tips

- `shape` changes attack/release; `mod` sets depth or ratio; `level` adjusts output.
- In Compressor, `excite_1` can act as an external detector.
- Try Vactrol with slow `excite_1` to open and close the gate.

## Ksoloti Note

`desktop_only`: two channels per voice, fixed storage and no allocations in `process()`.
