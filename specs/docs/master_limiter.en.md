# Safety Limiter

Zero-latency stereo brickwall limiter that protects the mix and effect chains. It catches peaks with a soft knee so no hard clipping appears.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: limited audio.

## Parameters

- `ceiling`: dBFS ceiling.
- `release`: envelope recovery.
- `enabled`: compare against bypass.

## Notes

Place it at the end of the rack and lower `ceiling` until the mix stops saturating the converter. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/master_limiter` object.
