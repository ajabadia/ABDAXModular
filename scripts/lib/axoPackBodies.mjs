import { WAVE13_PACK_MODULES } from './axoPackBodiesWave13.mjs';
import { WAVE14_PACK_MODULES } from './axoPackBodiesWave14.mjs';
import { Q27 } from './axoQ27.mjs';
export const PACK_MODULES = {
  ...WAVE13_PACK_MODULES, ...WAVE14_PACK_MODULES,
  juno_vcf: {
    uuid: 'abd00001-0001-4000-8000-000000000001',
    desc: 'ABD Juno-106 ZDF/TPT Filter (float-only + Q27 wrapper)',
    decl: `float s1 = 0.0f, s2 = 0.0f, s3 = 0.0f, s4 = 0.0f;\n${Q27}`,
    init: 's1 = s2 = s3 = s4 = 0.0f;',
    krate: `float cutNorm = clampf(q27f(param_cutoff) * 2.0f + q27f(inlet_cutoff_cv), 0.0f, 1.0f);
float resNorm = clampf(q27f(param_resonance) * 2.0f + q27f(inlet_res_cv), 0.0f, 0.98f);
float drv = 1.0f + q27f(param_drive) * 4.0f;
float fc = 20.0f * powf(2.0f, cutNorm * 9.8f);
float g = tanf(3.14159265f * clampf(fc, 20.0f, 18000.0f) / 48000.0f);
float G = g / (1.0f + g), k = resNorm * 3.85f;
int mode = param_mode;
for (int i = 0; i < BUFSIZE; i++) {
  float x = tanhf(q27f(inlet_in[i]) * drv);
  float S = G * G * G * s1 + G * G * s2 + G * s3 + s4;
  float u = (x - k * S) / (1.0f + k * G * G * G * G);
  float v1 = (u - s1) * G, y1 = v1 + s1; s1 = y1 + v1;
  float v2 = (y1 - s2) * G, y2 = v2 + s2; s2 = y2 + v2;
  float v3 = (y2 - s3) * G, y3 = v3 + s3; s3 = y3 + v3;
  float v4 = (y3 - s4) * G, y4 = v4 + s4; s4 = y4 + v4;
  outlet_out[i] = fq27(mode == 1 ? y2 : (mode == 2 ? (u - y1) : y4));
}`,
  },
  tb303_vcf: {
    uuid: 'abd00001-0002-4000-8000-000000000002',
    desc: 'ABD TB-303 Diode Ladder Filter (float-only + Q27 wrapper)',
    decl: `float s1 = 0.0f, s2 = 0.0f, s3 = 0.0f, s4 = 0.0f;\n${Q27}`,
    init: 's1 = s2 = s3 = s4 = 0.0f;',
    krate: `float cutNorm = clampf(q27f(param_cutoff) * 2.0f + q27f(inlet_cutoff_cv), 0.0f, 1.0f);
float resNorm = clampf(q27f(param_resonance) * 2.0f + q27f(inlet_res_cv), 0.0f, 0.99f);
float fc = 30.0f * powf(2.0f, cutNorm * 9.0f);
float g = tanf(3.14159265f * clampf(fc, 30.0f, 16000.0f) / 48000.0f);
float G = g / (1.0f + g), k = resNorm * 4.5f;
for (int i = 0; i < BUFSIZE; i++) {
  float u = tanhf((q27f(inlet_in[i]) - k * s4) * 1.25f);
  s1 += (u - s1) * G; s2 += (s1 - s2) * G; s3 += (s2 - s3) * G; s4 += (s3 - s4) * G;
  outlet_out[i] = fq27(s3 * 0.35f + s4 * 0.65f);
}`,
  },
  ms20_vcf: {
    uuid: 'abd00001-0003-4000-8000-000000000003',
    desc: 'ABD MS-20 Sallen-Key Filter (float-only + Q27 wrapper)',
    decl: `float z1 = 0.0f, z2 = 0.0f;\n${Q27}`,
    init: 'z1 = z2 = 0.0f;',
    krate: `float cutNorm = clampf(q27f(param_cutoff) * 2.0f + q27f(inlet_cutoff_cv), 0.0f, 1.0f);
float resNorm = clampf(q27f(param_resonance) * 2.0f + q27f(inlet_res_cv), 0.0f, 0.98f);
float drv = 1.0f + q27f(param_drive) * 4.0f;
float fc = 25.0f * powf(2.0f, cutNorm * 9.5f);
float g = tanf(3.14159265f * clampf(fc, 25.0f, 18000.0f) / 48000.0f);
float G = g / (1.0f + g), k = resNorm * 2.15f;
int mode = param_mode;
for (int i = 0; i < BUFSIZE; i++) {
  float x = tanhf(q27f(inlet_in[i]) * drv), fb = tanhf(k * (z1 - z2));
  float v1 = (x + fb - z1) * G, y1 = v1 + z1; z1 = y1 + v1;
  float v2 = (y1 - z2) * G, y2 = v2 + z2; z2 = y2 + v2;
  outlet_out[i] = fq27(mode == 1 ? (x - y2) : y2);
}`,
  },
  wavefolder: {
    uuid: 'abd00001-0004-4000-8000-000000000004',
    header: 'abd_wavefolder.hpp',
    desc: 'ABD West-Coast Sine Wavefolder (SSOT ABDShared primitive)',
    decl: `abd::dsp::Wavefolder dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setDrive(clampf(q27f(param_drive) * 2.0f + q27f(inlet_cv), 0.0f, 1.0f));
for (int i = 0; i < BUFSIZE; i++) outlet_out[i] = fq27(dsp.processSample(q27f(inlet_in[i])));`,
  },
  analog_overdrive: {
    uuid: 'abd00001-0005-4000-8000-000000000005',
    header: 'abd_analog_overdrive.hpp',
    desc: 'ABD Asymmetric Analog Overdrive (SSOT ABDShared primitive)',
    decl: `abd::dsp::AnalogOverdrive dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setDrive(clampf(q27f(param_drive) * 2.0f + q27f(inlet_drive_cv), 0.0f, 1.0f));
dsp.setSymmetry(clampf(q27f(param_symmetry) * 2.0f, 0.0f, 1.0f));
dsp.setTone(clampf(q27f(param_tone) * 2.0f, 0.0f, 1.0f));
dsp.setMix(clampf(q27f(param_mix) * 2.0f, 0.0f, 1.0f));
for (int i = 0; i < BUFSIZE; i++) outlet_out[i] = fq27(dsp.processSample(q27f(inlet_in[i])));`,
  },
  svf_moffatt_12db: {
    uuid: 'abd00001-0006-4000-8000-000000000006',
    header: 'abd_svf_moffatt_12db.hpp',
    desc: 'ABD Moffatt TPT 12dB SVF (SSOT ABDShared primitive)',
    decl: `abd::dsp::SvfMoffatt12dB dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setCutoffNorm(clampf(q27f(param_cutoff) * 2.0f, 0.0f, 1.0f));
dsp.setResonance(clampf(q27f(param_resonance) * 2.0f, 0.0f, 1.0f));
dsp.setMode(param_mode);
float cCv = q27f(inlet_cutoff_cv), rCv = q27f(inlet_res_cv);
for (int i = 0; i < BUFSIZE; i++) {
  auto y = dsp.processSample(q27f(inlet_in[i]), cCv, rCv);
  outlet_lp__out[i] = fq27(y.lp);
  outlet_bp__out[i] = fq27(y.bp);
  outlet_hp__out[i] = fq27(y.hp);
}`,
  },
  low_pass_gate: {
    uuid: 'abd00001-0007-4000-8000-000000000007',
    header: 'abd_low_pass_gate.hpp',
    desc: 'ABD Vactrol Low Pass Gate (SSOT ABDShared primitive)',
    decl: `abd::dsp::LowPassGate dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setMode(param_mode);
dsp.setAttackSeconds(0.001f + q27f(param_attack) * 1.0f);
dsp.setReleaseSeconds(0.01f + q27f(param_release) * 3.0f);
dsp.setResonance(clampf(q27f(param_resonance) * 2.0f, 0.0f, 1.0f));
dsp.setPing(clampf(q27f(param_ping) * 2.0f, 0.0f, 1.0f));
float g = q27f(inlet_gate) * 2.0f, tr = q27f(inlet_trigger) * 2.0f;
for (int i = 0; i < BUFSIZE; i++) outlet_lp__out[i] = fq27(dsp.processSample(q27f(inlet_in[i]), g, tr));`,
  },
  noise_gate: {
    uuid: 'abd00012-0001-4000-8000-000000000012',
    header: 'DspEffects/DspNoiseGate.h',
    desc: 'ABD Noise Gate / Ducker (SSOT ABDShared DspNoiseGate)',
    decl: `abd::dsp::DspNoiseGate dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f); dsp.setPower(true);',
    krate: `dsp.setThresholdNorm(clampf(q27f(param_threshold), 0.0f, 1.0f));
dsp.setRangeNorm(clampf(q27f(param_range), 0.0f, 1.0f));
dsp.setAttackNorm(clampf(q27f(param_attack), 0.0f, 1.0f));
dsp.setReleaseNorm(clampf(q27f(param_release), 0.0f, 1.0f));
dsp.setHoldNorm(clampf(q27f(param_hold), 0.0f, 1.0f));
dsp.setPunchNorm(clampf(q27f(param_punch), 0.0f, 1.0f));
dsp.setMode(param_mode);
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
  cabinet_dist: {
    uuid: 'abd00012-0002-4000-8000-000000000012',
    header: 'DspEffects/DspMS2000VoiceDistortion.h',
    desc: 'ABD MS2000 Cabinet Distortion (SSOT ABDShared DspMS2000VoiceDistortion)',
    decl: `abd::dsp::DspMS2000VoiceDistortion dspL, dspR;\n${Q27}`,
    init: 'dspL.prepare(48000.0f); dspR.prepare(48000.0f);',
    krate: `float drive = clampf(q27f(param_drive), 0.0f, 1.0f);
float mix = clampf(q27f(param_mix), 0.0f, 1.0f);
for (int i = 0; i < BUFSIZE; i++) {
  float dryL = q27f(inlet_in_l[i]), dryR = q27f(inlet_in_r[i]);
  float wetL = dspL.processSample(dryL, drive), wetR = dspR.processSample(dryR, drive);
  outlet_out_l[i] = fq27(dryL + (wetL - dryL) * mix);
  outlet_out_r[i] = fq27(dryR + (wetR - dryR) * mix);
}`,
  },
  ducking_delay: {
    uuid: 'abd00012-0003-4000-8000-000000000012',
    header: 'DspEffects/DspDuckingDelay.h',
    desc: 'ABD Ducking Delay (SSOT ABDShared DspDuckingDelay)',
    decl: `abd::dsp::DspDuckingDelay dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setMixNorm(clampf(q27f(param_mix), 0.0f, 1.0f));
dsp.setTimeNorm(clampf(q27f(param_time), 0.0f, 1.0f));
dsp.setFeedbackNorm(clampf(q27f(param_feedback), 0.0f, 1.0f));
dsp.setThresholdNorm(clampf(q27f(param_threshold), 0.0f, 1.0f));
dsp.setRatioNorm(clampf(q27f(param_ratio), 0.0f, 1.0f));
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
  env_4l4t: {
    uuid: 'abd00012-0004-4000-8000-000000000012',
    header: 'DspCore/DspNeuronEnvelope.h',
    desc: 'ABD Neuron 4L4T Free Envelope (SSOT ABDShared DspNeuronShaper4T4L)',
    decl: `abd::dsp::DspNeuronShaper4T4L dsp;\nbool prevGate = false, prevTrig = false;\n${Q27}`,
    init: 'dsp.prepare(48000.0f); dsp.setCalibration(20.0f);',
    krate: `dsp.setParameters(clampf(q27f(param_level1), -1.0f, 1.0f), clampf(q27f(param_level2), -1.0f, 1.0f), clampf(q27f(param_level3), -1.0f, 1.0f), clampf(q27f(param_level4), -1.0f, 1.0f), clampf(q27f(param_time1), 0.0f, 1.0f), clampf(q27f(param_time2), 0.0f, 1.0f), clampf(q27f(param_time3), 0.0f, 1.0f), clampf(q27f(param_time4), 0.0f, 1.0f), param_repeat != 0);
for (int i = 0; i < BUFSIZE; i++) {
  bool gate = q27f(inlet_gate[i]) > 0.5f;
  bool trig = q27f(inlet_trig[i]) > 0.5f;
  if ((trig && !prevTrig) || (gate && !prevGate)) dsp.trigger();
  if (!gate && prevGate) dsp.release();
  prevGate = gate; prevTrig = trig;
  outlet_out[i] = fq27(dsp.process());
}`,
  },
  master_limiter: {
    uuid: 'abd00012-0005-4000-8000-000000000012',
    header: 'DspEffects/MasterSafetyLimiter.h',
    desc: 'ABD Master Safety Limiter (SSOT ABDShared MasterSafetyLimiter)',
    decl: `abd::dsp::MasterSafetyLimiter dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setCeilingDb(-12.0f + clampf(q27f(param_ceiling), 0.0f, 1.0f) * 12.0f);
dsp.setReleaseMs(5.0f + clampf(q27f(param_release), 0.0f, 1.0f) * 495.0f);
dsp.setEnabled(param_enabled != 0);
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
};
