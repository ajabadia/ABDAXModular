# ABD Audio Out 8 - Ksoloti Desktop

## Summary

Multichannel master output with up to 8 channels, `level`, and soft `limiter`.

## Signal Flow

Inputs `in_1..in_8`. On multichannel interfaces or VST hosts each channel routes discretely; on stereo hosts odd channels mix to L and even channels mix to R automatically.

## Tips

- Keep all 8 discrete connections even when monitoring temporarily in stereo.
- Keep `limiter` enabled to tame peaks when channels fold down to L/R.
- Use standard `audio_out` when a patch only needs portable stereo.
