# hilbert - Ksoloti Desktop

## Summary

12-pole quadrature Hilbert transformer providing 90-degree phase-shifted signals across the audible spectrum.

## Signal Flow

Takes audio at `in` and outputs quadrature components `re` (0 deg) and `im` (90 deg).

## Tips

- Combine `re` and `im` with complex_mod for single-sideband frequency shifting.
- Route `re` and `im` to stereo channels for wide quadrature spacing.
- Requires no parameter tuning to operate cleanly.
