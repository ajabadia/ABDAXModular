# Cabinet Distortion

Asymmetric distortion with a cabinet resonator inspired by the Korg MS2000. Adds speaker body and a vocal edge to synths, pads and bass.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: distorted audio.

## Parameters

- `drive`: gain and amount of saturation.
- `mix`: dry/wet balance.

## Notes

Each channel keeps its own state, so the stereo image does not collapse. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/cabinet_dist` object.
