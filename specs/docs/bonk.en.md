# bonk - Ksoloti Desktop

## Summary

Real-time audio onset and transient detector generating trigger pulses, peak velocity CV, and fast envelope.

## Signal Flow

Analyzes `in` using `thresh`, `min_time`, and `mask` to output `trig`, `vel`, and `env`.

## Tips

- Raise `thresh` if background noise causes false triggers.
- Increase `min_time` to debounce double hits or long attacks.
- Patch `trig` to envelopes and `vel` to filter or VCA modulation.
