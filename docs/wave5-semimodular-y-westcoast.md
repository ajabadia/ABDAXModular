# Oleada 5 — Semimodulares Neutron / MS-20 / West-Coast

Fecha base: 2026-12-02

Esta oleada agrupa tres familias de módulos semimodulares que complementan la paleta
digital de specs/modules sin repetir su función: un VCO con morphing continuo de forma de
onda, un filtro SVF y un pliegue de onda tipo Buchla, junto a revestimientos de la
estética West-Coast (LPG, overdrive cálido, BBD, sample & hold).

## Catálogo de la oleada

| Módulo | File | Familia | Resumen |
|---|---|---|---|
| sample_and_hold | `specs/wave5/sample_and_hold.module.json` | S&H + slew | Sample & Hold con slew opcional |
| morph_osc_3340 | `specs/wave5/morph_osc_3340.module.json` | VCO CEM3340 | VCO con morphing de forma de onda, sub, PWM y sync |
| svf_moffatt_12db | `specs/wave5/svf_moffatt_12db.module.json` | Filtro SVF | SVF 12 dB tipo Moffatt, modos LP/BP/HP, CV de corte y resonancia |
| bbd_delay_mn3207 | `specs/wave5/bbd_delay_mn3207.module.json` | Delay BBD | Delay analógico BBD tipo MN3207, modulación de tiempo y feedback |
| analog_overdrive | `specs/wave5/analog_overdrive.module.json` | Saturador | Overdrive / saturador asimétrico cálido con tono y mezcla |
| wavefolder | `specs/wave5/wavefolder.module.json` | Pliegue | Plegador de onda tipo Buchla / ELSE `fold~` con drive, simetría y CV |
| low_pass_gate | `specs/wave5/low_pass_gate.module.json` | LPG | LPG estilo West-Coast con modos VCA/VCF/Both y ping por trigger/vactrol |

## Cross-check contra Ksoloti

Se cruzó cada módulo contra `specs/ksoloti/ksoloti_index.json` y la estrategia DSP de
referencia `docs/18-estrategia-dsp-compartido-pd-ksoloti.md`.

Los criterios usados son los siguientes:

1. Existe un objeto `axoloti.object` con `bucket.id` de Ksoloti igual al id del módulo o a
   su equivalente semántico más cercano.
2. El objeto está disponible en la librería de Ksoloti que usa el autor (no es un objeto
   externo sin indexar).
3. La estrategia DSP compartida permite portar la implementación en float-only con
   `kSubBlockSize = 16` sin perder el comportamiento esperado.

Decisiones de `desktop_only` vs `portable`:

- Se prefiere `portable` solo cuando el equivalente stock de Ksoloti existe y la
  característica central del módulo ya está cubierta por ese objeto con un perfil
  exportable razonable.
- Se marca `desktop_only` cuando la funcionalidad depende de un bloque DSP difícil de
  portar por ahora o cuando Ksoloti no tiene equivalente cercano.

Resultado resumido:

- `sample_and_hold`: hay `samplehold` en el índice (dos entries). Equivalente stock
  presente → `portable`.
- `morph_osc_3340`: no existe un único objeto igual; los osciladores básicos sí están
  presentes, pero el morphing continuo y las salidas de forma de onda múltiple no están
  cubiertos por un equivalente directo → `desktop_only` para esta oleada.
- `svf_moffatt_12db`: figuran `bp svf`, `lp svf`, `hp svf` en el índice. Cubierto por
  objetos SVF → `portable` como familia, aunque el modo “Moffatt 12 dB” puede ser
  una capa adicional de dislikes/expresión.
- `bbd_delay_mn3207`: no se encontró un objeto BBD/MN3207 directo en el índice → `desktop_only` para esta oleada.
- `analog_overdrive`: no se encontró saturador asimétrico cálido equivalente en el índice → `desktop_only` para esta oleada.
- `wavefolder`: no se encontró un pliegue de onda equivalente directo en el índice → `desktop_only` para esta oleada.
- `low_pass_gate`: no se encontró un LPG con modos VCA/VCF/Both y ping equivalente en el índice → `desktop_only` para esta oleada.

## Candidatos prioritarios para el pack `abdsynths/*.axo`

Se marcan como candidatos prioritarios los módulos que pueden llegar a perfiles
exportables en float-only con `kSubBlockSize = 16` y que aportan una carencia clara en
Ksoloti:

1. `morph_osc_3340` si se define una implementación de morphing de forma de onda que
   encaje en el perfil float-only.
2. `svf_moffatt_12db` como envoltorio semimodular del SVF con modo de operación,
   CV de corte y resonancia.
3. `wavefolder` si se adopta una forma de pliegue compatible con `fold~` y con un
   comportamiento estable en float.

Los módulos que dependen de BBD, saturación asimétrica fuerte o LPG con ping/vactrol
permanecen como `desktop_only` para esta oleada hasta que haya una decisión de perfil
DSP más clara.

## Notas de documentación

- Cada manifiesto está en `specs/wave5/*.module.json` y pasa la validación de
  `scripts/wave5_drafts.test.mjs`.
- El índice de Ksoloti usado para el cross-check es `specs/ksoloti/ksoloti_index.json`.
- La referencia de estrategia DSP compartida es `docs/18-estrategia-dsp-compartido-pd-ksoloti.md`.
