# Stereo Combulator

Crossed two-comb filter network that adds metallic resonances, string-like bodies and room colour without needing an LFO. An excellent way to turn noise or transients into pitch.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: processed audio.

## Parameters

- `mix`: amount of comb network in the output.
- `delay_l`, `delay_r`: time of each comb, from 1 to 50 ms; sets the pitch of the resonance.
- `feedback`: cross-channel feedback; lengthens the tail.
- `damping`: filters the feedback to darken the repeats.

## Notes

Tune `delay_l` and `delay_r` to musical intervals to get resonant chords. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/combulator` object.
