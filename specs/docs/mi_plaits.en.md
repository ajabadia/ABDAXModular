# MI Plaits · Ksoloti Desktop

## Summary

All 24 models of the Plaits macro oscillator, in engine-registry order: virtual analog VCF, phase distortion, six-op FM A/B/C, wave terrain, string machine, chiptune, virtual analog, waveshaping, two-operator FM, granular, additive, wavetable, chord, speech, swarm, noise, particle, string, modal, bass drum, snare drum and hi-hat. The internal LPG is still driven by `lpg_decay`.

## Signal Flow

1V/oct CV into `v_oct` and a trigger into `trig`; `harmonics`, `timbre` and `morph` take CV through `harm_cv`, `timbre_cv` and `morph_cv`. Outputs `out` and `aux` (audio).

## Tips

- `model` swaps the engine: try each value before searching the sound in the other controls.
- Raise `timbre` to open the model; `lpg_decay` runs from a short pluck (0) to a ~300 ms tail (127), and the LPG stays open while the gate is high.
- `aux` usually carries a second voice or the sub-oscillator: blend it with `out` for weight. `voices` caps the patch polyphony (1-16, 16 by default): chord, particle, string and modal stop at 8 voices, bass drum and snare at 4, and the rest reach 16; cutting voices never changes the timbre of the ones that play.

## Firmware Port

All 24 engines are Plaits' own code, not approximations: `plaits::Voice`, `resources.cc` and the minimal `stmlib` are vendored in `Source/DSP/Vendor`, and the module only maps ports, parameters and gate onto the firmware contract. The reference comparator (`refcmp`) renders the same patch with the firmware and with this module: all 24 models match sample for sample (correlation 1.000 and 0.0 dB difference, with the random generator seeded identically in both).

The firmware is written for 47,872.34 Hz, so the module renders internally at that rate and resamples to the project rate: pitch, filters and envelopes do not depend on the host rate. Above 47,872.34 Hz the resampling is linear interpolation; below it, as at 44.1 kHz, the signal goes through a 32-tap polyphase windowed sinc with the cutoff at 90 % of the host Nyquist, which takes the 22-24 kHz fold from ~0 dB down to -18..-40 dB. The `testPlaitsResampleAliasing` test watches that fold at 44.1 kHz and fails if it rises above -12 dB. The gate feeds `level` and `trigger` together, so the LPG opens while the cable is high and decays when it is released.

The module state is 718 KB: 16 `plaits::Voice` instances plus each one's working arena (the firmware frees that arena before initialising every engine, so the per-voice peak is that of the largest engine). Measured cost with the gate held (`PLAITS_MODEL`, 500 blocks): from 2.6 % (chiptune) to 24.3 % (chord). Every engine has a voice ceiling (`modelVoiceCeiling`), declared in the manifest's `polyphonyCeilings` field (`specs/modules/mi_plaits.module.json`, one value per model) rather than hard-coded in the DSP: chord, particle, string and modal stop at 8, bass drum and snare at 4, the rest reach 16, so a chord instance never goes past 24.3 % even if the patch asks for 16; at their ceilings particle measures 13.3 %, string 14.2 %, modal 12.6 %, bass drum 9.5 % and snare 4.5 %. The `voices` parameter also caps how many voices are processed without changing the timbre of the ones that remain: with 4 the chord drops to 12.6 % and with 1 to 3.2 %, and in mono the output is bit-identical with any limit.

## Ksoloti Note

`desktop_only`: there is no equivalent Ksoloti object, and the full port does not fit its RAM budget. The DSP is the vendored Plaits firmware (`plaits::Voice`, `resources.cc` and the minimal `stmlib`), with all 24 engines and the original LPG: no generated tables or coded patches. It renders at 47,872.34 Hz and resamples to the project rate.
