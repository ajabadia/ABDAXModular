# Ducking Delay

Dynamic delay inspired by the TC Electronic 2290: the echo steps aside on its own when the main source exceeds the threshold. Ideal for vocals and solos that need space without losing the tail.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: audio with echo.

## Parameters

- `time`, `feedback`: delay time and repeats.
- `threshold`, `ratio`: ducking sensitivity and depth.
- `mix`: dry/wet balance.

## Notes

With a low `threshold` the echo almost disappears while the source plays and returns in the gaps. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/ducking_delay` object.
