# Spectral Enhancer

Three-band psychoacoustic exciter that adds presence and air without raising the overall level. Ideal at the end of the chain so a mix reads better on small speakers.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: processed audio.

## Parameters

- `out_gain`: output level.
- `spread`: stereo widening.
- `bass_gain`, `bass_freq`: bass shelf to add weight or clean up the low end.
- `mid_gain`, `mid_q`: mid bell to push vocals and instruments forward.
- `hi_gain`, `hi_freq`: harmonic highs that add brightness and detail.
- `solo`: audition the mid band only for precise tuning.

## Notes

Raise `hi_gain` gradually: the exciter creates new harmonics and can tire the ear if overused. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/enhancer` object.
