# Clds (Clouds)

## Summary

Portable (Axoloti fx/clds/clds): granular/texture processor with mix and internal reverb. Simplified desktop DSP implementation with the same port/parameter contract.

## Signal flow

- Inputs: L/R audio, freeze/trig, CVs for position/size/pitch/density/texture/mix/spread/feedback/reverb/mode and mono/lofi/silence/bypass gates.
- Outputs: L/R audio.

## Usage

- Set `position/size/density/texture` for granular character.
- Use `mix` and `reverb` to balance dry/processed signal.
- `bypass` passes input through; `silence` mutes processed output.
