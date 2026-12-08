# Brds Feedback FM · Ksoloti Portable

## Summary

Portable: Two-operator FM with its own feedback: the output shifts the modulator phase as well as the carrier. `timbre` sets the depth, `color` the frequency ratio (1x at the centre) and `pitch` the note.

## Signal Flow

- Pitch CV into `pitch` (1V/oct, semitones).
- Index CV into `timbre` (0-127, FM depth).
- Colour CV into `color` (0-127, modulator ratio).
- Output `wave` (bipolar audio).

## Tips

- High `timbre` with `color` at the centre gives metallic tones and noise; lower it for clean sines.
- The index shrinks on high notes by itself, so the feedback stays under control.
- Push `color` to the extremes for inharmonic ratios and bells; the centre is 1:1.

## Ksoloti Note

- `portable`: the `osc/brds/feedbackfm` object is exported from Ksoloti 1.1.0 with the same sound.
- The feedback is fixed (1/8 of a cycle into the modulator), as in `RenderFeedbackFm`; there is no amount parameter.
