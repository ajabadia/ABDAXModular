# ABD Audio In 8 - Ksoloti Desktop

## Summary

Multichannel audio input with up to 8 discrete channels and shared `gain`.

## Signal Flow

Outputs `out_1..out_8`. On multichannel interfaces or DAWs it delivers 8 discrete channels; on stereo hosts it delivers channels 1 and 2 and mutes 3..8.

## Tips

- Set `gain` to match your audio interface level.
- When opening the patch on web or a stereo host, channels 3..8 stay silent.
- `desktop_only` module for multichannel routing.
