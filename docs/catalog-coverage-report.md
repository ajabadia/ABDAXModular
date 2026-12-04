# Cobertura del catalogo de modulos

Generado con `node scripts/audit_catalog_coverage.mjs` sobre `specs/modules/*.module.json`.
Fuentes cruzadas: `Source/Generated/ModuleSpecs.gen.h`, `WebUI/src/preview/wasmSync.mjs`,
`specs/docs/{modules,wave3_5_6,wave4_7}_help.json` y `../ABDShared/Assets/modules/<id>.webp`.

## Resumen

| Categoria | Cobertura | Estado |
| --- | --- | --- |
| ModuleSpecs.gen.h (modulos) | 55/55 | ok |
| ModuleSpecs.gen.h (ParamId) | 222/222 | ok |
| wasmSync.mjs (MODULE_ID_TO_ENUM) | 55/55 | ok |
| wasmSync.mjs (PARAM_KEY_TO_ID) | 222/222 | ok |
| Fichas tecnicas ES/EN | 55/55 | ok |
| Miniaturas WebP | 15/55 | faltan 40 |

Codigo y fichas al 100%; las miniaturas son la unica categoria con huecos.

## Modulos sin miniatura WebP (40)

- `adsr`
- `analog_overdrive`
- `bbd_delay_mn3207`
- `chorus`
- `clock_divider`
- `comparator_logic`
- `crossfader`
- `drift_hub`
- `edrum_kick`
- `env_analog`
- `fair_comp`
- `freq_shifter`
- `juno_vcf`
- `lfo_analog`
- `low_pass_gate`
- `macro_osc`
- `math_ops`
- `minmg_vco`
- `morph_osc_3340`
- `ms2000_ensemble`
- `ms20_vcf`
- `nimbus_granular`
- `pan_cv`
- `phaser4`
- `rand_cv`
- `rectifier`
- `resonator`
- `reverb_fdn`
- `ring_mod`
- `sample_and_hold`
- `shimmer_delay`
- `solina_ensemble`
- `step_seq_16`
- `stomp_drive`
- `svf_moffatt_12db`
- `tb303_vcf`
- `vcf`
- `vocoder`
- `wave_shaper`
- `wavefolder`

Los 15 modulos con WebP son: `attenuverter`, `audio_in`, `audio_out`, `clock_sync`, `env_follower`, `lfo`, `midi_cv`, `midi_monitor`, `mixer`, `noise_sh`, `quantizer`, `slew_glide`, `vca`, `vco`, `vu_scope`.

## Estado por modulo

| Modulo | Familia | Params | ModuleSpecs.gen.h | wasmSync.mjs | Ficha ES/EN | WebP |
| --- | --- | --- | --- | --- | --- | --- |
| `adsr` | env | 4 | ok | ok | ok | falta |
| `analog_overdrive` | fx | 4 | ok | ok | ok | falta |
| `attenuverter` | utility | 3 | ok | ok | ok | ok |
| `audio_in` | io | 2 | ok | ok | ok | ok |
| `audio_out` | io | 3 | ok | ok | ok | ok |
| `bbd_delay_mn3207` | fx | 4 | ok | ok | ok | falta |
| `chorus` | fx | 3 | ok | ok | ok | falta |
| `clock_divider` | sequencer | 1 | ok | ok | ok | falta |
| `clock_sync` | sequencer | 3 | ok | ok | ok | ok |
| `comparator_logic` | utility | 2 | ok | ok | ok | falta |
| `crossfader` | utility | 1 | ok | ok | ok | falta |
| `drift_hub` | utility | 3 | ok | ok | ok | falta |
| `edrum_kick` | osc | 4 | ok | ok | ok | falta |
| `env_analog` | env | 4 | ok | ok | ok | falta |
| `env_follower` | env | 3 | ok | ok | ok | ok |
| `fair_comp` | fx | 12 | ok | ok | ok | falta |
| `freq_shifter` | fx | 5 | ok | ok | ok | falta |
| `juno_vcf` | filter | 4 | ok | ok | ok | falta |
| `lfo` | lfo | 4 | ok | ok | ok | ok |
| `lfo_analog` | lfo | 6 | ok | ok | ok | falta |
| `low_pass_gate` | fx | 5 | ok | ok | ok | falta |
| `macro_osc` | osc | 8 | ok | ok | ok | falta |
| `math_ops` | utility | 2 | ok | ok | ok | falta |
| `midi_cv` | io | 3 | ok | ok | ok | ok |
| `midi_monitor` | telemetry | 0 | ok | ok | ok | ok |
| `minmg_vco` | osc | 5 | ok | ok | ok | falta |
| `mixer` | utility | 6 | ok | ok | ok | ok |
| `morph_osc_3340` | osc | 6 | ok | ok | ok | falta |
| `ms2000_ensemble` | fx | 2 | ok | ok | ok | falta |
| `ms20_vcf` | filter | 4 | ok | ok | ok | falta |
| `nimbus_granular` | fx | 5 | ok | ok | ok | falta |
| `noise_sh` | utility | 1 | ok | ok | ok | ok |
| `pan_cv` | utility | 1 | ok | ok | ok | falta |
| `phaser4` | fx | 5 | ok | ok | ok | falta |
| `quantizer` | utility | 2 | ok | ok | ok | ok |
| `rand_cv` | utility | 2 | ok | ok | ok | falta |
| `rectifier` | fx | 1 | ok | ok | ok | falta |
| `resonator` | fx | 5 | ok | ok | ok | falta |
| `reverb_fdn` | fx | 5 | ok | ok | ok | falta |
| `ring_mod` | fx | 7 | ok | ok | ok | falta |
| `sample_and_hold` | utility | 2 | ok | ok | ok | falta |
| `shimmer_delay` | fx | 5 | ok | ok | ok | falta |
| `slew_glide` | utility | 3 | ok | ok | ok | ok |
| `solina_ensemble` | fx | 6 | ok | ok | ok | falta |
| `step_seq_16` | sequencer | 16 | ok | ok | ok | falta |
| `stomp_drive` | fx | 3 | ok | ok | ok | falta |
| `svf_moffatt_12db` | filter | 3 | ok | ok | ok | falta |
| `tb303_vcf` | filter | 2 | ok | ok | ok | falta |
| `vca` | vca | 3 | ok | ok | ok | ok |
| `vcf` | filter | 6 | ok | ok | ok | falta |
| `vco` | osc | 5 | ok | ok | ok | ok |
| `vocoder` | fx | 7 | ok | ok | ok | falta |
| `vu_scope` | telemetry | 2 | ok | ok | ok | ok |
| `wave_shaper` | fx | 5 | ok | ok | ok | falta |
| `wavefolder` | fx | 4 | ok | ok | ok | falta |

## Uso

```
node scripts/audit_catalog_coverage.mjs
node --test scripts/audit_catalog_coverage.test.mjs
```
