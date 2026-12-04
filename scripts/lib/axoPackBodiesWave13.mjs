const Q27 = `static inline float q27f(int32_t v) { return (float)v * (1.0f / 134217728.0f); }
static inline int32_t fq27(float v) {
  if (v > 0.9999f) v = 0.9999f; else if (v < -0.9999f) v = -0.9999f;
  return (int32_t)(v * 134217728.0f);
}
static inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }`;

export const WAVE13_PACK_MODULES = {
  decim_delay: {
    uuid: 'abd00013-0001-4000-8000-000000000013',
    header: 'DspEffects/DspDecimDelay.h',
    desc: 'ABD Lo-Fi Decim Delay (SSOT ABDShared DspDecimDelay)',
    decl: `abd::dsp::DspDecimDelay dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setMixNorm(clampf(q27f(param_mix), 0.0f, 1.0f));
dsp.setTimeNorm(clampf(q27f(param_time), 0.0f, 1.0f));
dsp.setDownSampleNorm(clampf(q27f(param_downsample), 0.0f, 1.0f));
dsp.setBitReduceNorm(clampf(q27f(param_bit_reduce), 0.0f, 1.0f));
dsp.setCutoffNorm(clampf(q27f(param_cutoff), 0.0f, 1.0f));
dsp.setResonanceNorm(clampf(q27f(param_resonance), 0.0f, 1.0f));
dsp.setFeedLNorm(clampf(q27f(param_feed_l), 0.0f, 1.0f));
dsp.setFeedRNorm(clampf(q27f(param_feed_r), 0.0f, 1.0f));
dsp.setFilterType(param_filter_type);
dsp.setFactorLNorm(clampf((float)param_factor_l / 8.0f, 0.0f, 1.0f));
dsp.setFactorRNorm(clampf((float)param_factor_r / 8.0f, 0.0f, 1.0f));
dsp.setDecimatePre(param_decimate_pre == 0);
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
  enhancer: {
    uuid: 'abd00013-0002-4000-8000-000000000013',
    header: 'DspEffects/DspEnhancer.h',
    desc: 'ABD Three-Band Spectral Enhancer (SSOT ABDShared DspEnhancer)',
    decl: `abd::dsp::DspEnhancer dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setParameter(0, clampf(q27f(param_out_gain), 0.0f, 1.0f));
dsp.setParameter(1, clampf(q27f(param_spread), 0.0f, 1.0f));
dsp.setParameter(2, clampf(q27f(param_bass_gain), 0.0f, 1.0f));
dsp.setParameter(3, clampf(q27f(param_bass_freq), 0.0f, 1.0f));
dsp.setParameter(4, clampf(q27f(param_mid_gain), 0.0f, 1.0f));
dsp.setParameter(5, clampf(q27f(param_mid_q), 0.0f, 1.0f));
dsp.setParameter(6, clampf(q27f(param_hi_gain), 0.0f, 1.0f));
dsp.setParameter(7, clampf(q27f(param_hi_freq), 0.0f, 1.0f));
dsp.setParameter(8, param_solo != 0 ? 1.0f : 0.0f);
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
  combulator: {
    uuid: 'abd00013-0003-4000-8000-000000000013',
    header: 'DspEffects/DspCombulator.h',
    desc: 'ABD Crossed Stereo Comb Network (SSOT ABDShared DspCombulator)',
    decl: `abd::dsp::DspCombulator dsp;\n${Q27}`,
    init: 'dsp.prepare(48000.0f);',
    krate: `dsp.setParameter(0, clampf(q27f(param_mix), 0.0f, 1.0f));
dsp.setParameter(1, clampf(q27f(param_delay_l), 0.0f, 1.0f));
dsp.setParameter(2, clampf(q27f(param_delay_r), 0.0f, 1.0f));
dsp.setParameter(3, clampf(q27f(param_feedback), 0.0f, 1.0f));
dsp.setParameter(4, clampf(q27f(param_damping), 0.0f, 1.0f));
float tl[BUFSIZE], tr[BUFSIZE];
for (int i = 0; i < BUFSIZE; i++) { tl[i] = q27f(inlet_in_l[i]); tr[i] = q27f(inlet_in_r[i]); }
dsp.process(tl, tr, tl, tr, BUFSIZE);
for (int i = 0; i < BUFSIZE; i++) { outlet_out_l[i] = fq27(tl[i]); outlet_out_r[i] = fq27(tr[i]); }`,
  },
};
