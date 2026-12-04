# Noise Gate / Ducker

Stereo noise gate with three characters: Gate to mute between phrases, Transient to keep the attack and Ducker to lower the signal when another source enters. Cleans takes and adds punch.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: processed audio.

## Parameters

- `threshold`: opening level.
- `range`: attenuation when the gate is closed.
- `attack`, `release`, `hold`: envelope times.
- `punch`: transient boost in Transient mode.
- `mode`: Gate, Transient or Ducker.

## Notes

In Ducker mode raise `threshold` until the background music steps aside without pumping. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/noise_gate` object.
