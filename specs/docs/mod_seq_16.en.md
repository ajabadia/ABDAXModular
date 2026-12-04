# Mod Sequence 16

Sixteen-step modulation sequencer built to move parameters, not notes. It follows the rack tempo, can run forward, backward, bouncing or at random, and its steps can be stepped or glided.

## Ports

- `reset`: pulse that returns the sequence to its first step.
- `cv`: modulation output between 0 and 1.

## Parameters

- `step1` to `step16`: value of each step.
- `length`: number of active steps.
- `mode`: direction of the run.
- `motion`: stepped or glided.
- `rate`: note value of each step, from 1/48 to 1/1.

## Notes

The internal clock takes the tempo from the rack, so no clock cable is needed. Runs on desktop (VST3/Standalone) and on Ksoloti/Axoloti hardware through the `abdsynths/mod_seq_16` object.
