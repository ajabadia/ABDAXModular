# Decim Delay

Lo-fi delay that sounds like an old sampler: degraded repeats, less bandwidth and a touch of digital grit. Great for dub, electro and broken textures.

## Ports

- `in_l`, `in_r`: audio input.
- `out_l`, `out_r`: processed audio.

## Parameters

- `mix`: dry/wet balance.
- `time`: base delay time.
- `downsample`: lowers the sample rate and adds coarseness.
- `bit_reduce`: lowers the bit depth for a dirtier grain.
- `cutoff`, `resonance`: filter in the delay path to darken or tune the repeats.
- `feed_l`, `feed_r`: independent feedback per channel.
- `filter_type`: Lowpass, Highpass, Bandpass or Notch.
- `factor_l`, `factor_r`: rhythmic multiplier from 1/4 to 3x per channel.
- `decimate_pre`: decimation before the loop (Pre) or at the output (Post).

## Notes

With high `mix` and low `bit_reduce` you get worn-tape echoes; with high `downsample`, an 8-bit sampler character. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/decim_delay` object.
