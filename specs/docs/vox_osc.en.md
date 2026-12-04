# Vox Wave Osc

Formant oscillator that sings vowels. A pulse train with smoothed edges excites a resonant chamber that follows the pitch, and the vowel control decides whether it sounds like A, E, I, O or U.

## Ports

- `pitch`: pitch in volts per octave (0 V = middle C).
- `vowel_cv`: sweeps the vowels with an LFO or an envelope.
- `formant_cv`: opens or closes the chamber resonance.
- `out`: oscillator audio.

## Parameters

- `vowel`: base position across the five vowels.
- `formant`: base formant shift, from dark to nasal.
- `fine`: fine detune in cents for choirs and layers.

## Notes

A single oscillator sounds like a synthetic voice; two instances with opposite `fine` and different vowels sound like a choir. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/vox_osc` object.
