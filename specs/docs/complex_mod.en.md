# complex_mod - Ksoloti Desktop

## Summary

Four-quadrant complex multiplier designed for single-sideband (SSB) frequency shifting and spectral rotation.

## Signal Flow

Multiplies complex pairs `a_re`/`a_im` and `b_re`/`b_im` scaled by `gain` to `re` and `im`.

## Tips

- Feed a Hilbert pair into `a_re`/`a_im` and quadrature sine/cosine into `b_re`/`b_im`.
- The `re` output yields clean shifted frequencies without carrier bleed.
- Adjust `gain` to compensate output headroom.
