const Q27 = `static inline float q27f(int32_t v) { return (float)v * (1.0f / 134217728.0f); }
static inline int32_t fq27(float v) {
  if (v > 0.9999f) v = 0.9999f; else if (v < -0.9999f) v = -0.9999f;
  return (int32_t)(v * 134217728.0f);
}
static inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }`;

// Objetos portables del pack ABD. Los parametros de paso 1 llegan como
// int32.hradio (indice 0..N-1), asi que se reescalan al rango del manifiesto.
export const WAVE14_PACK_MODULES = {
  vox_osc: {
    uuid: 'abd00014-0001-4000-8000-000000000014',
    desc: 'ABD Vox Wave formant oscillator (float-only + Q27 wrapper)',
    decl: `float phase = 0.0f, c1 = 0.0f, c2 = 0.0f;\n${Q27}`,
    init: 'phase = c1 = c2 = 0.0f;',
    krate: `float vowel = clampf(q27f(param_vowel) + q27f(inlet_vowel_cv), 0.0f, 1.0f);
float shift = clampf(q27f(param_formant) + q27f(inlet_formant_cv), 0.0f, 1.0f);
float fineCt = q27f(param_fine) * 100.0f;
float note = 60.0f + q27f(inlet_pitch) * 12.0f + fineCt * 0.01f;
float hz = 440.0f * powf(2.0f, (note - 69.0f) / 12.0f);
float inc = clampf(hz / 48000.0f, 0.0f, 0.45f);
float eff = clampf(vowel + shift * 0.35f, 0.0f, 1.0f);
float shaped = 2.0f * (eff * (0.384152f + eff * 0.483373f));
float fhz = clampf(hz * (1.5f + shaped * 3.0f), 150.0f, 19000.0f);
float f = clampf(2.0f * sinf(3.14159265f * fhz / 48000.0f), 0.01f, 0.92f);
for (int i = 0; i < BUFSIZE; i++) {
  float phi = 2.0f * phase - 1.0f;
  phase += inc; if (phase >= 1.0f) phase -= 1.0f;
  float dist = 1.0f - fabsf(phi);
  float slope = clampf(0.25f / (inc > 0.0005f ? inc : 0.0005f), 2.0f, 64.0f);
  float u = clampf(dist * slope, 0.0f, 1.0f);
  float w = 1.0f - (1.0f - u) * (1.0f - u);
  float hp = phi * w * 0.35f - c2 - 0.22f * c1;
  c1 = clampf(c1 + f * hp, -1.0f, 1.0f);
  c2 = clampf(c2 + f * c1, -1.0f, 1.0f);
  outlet_out[i] = fq27(clampf(c1 * 1.4f + c2 * 0.6f, -1.0f, 1.0f));
}`,
  },
  cz_env8: {
    uuid: 'abd00014-0002-4000-8000-000000000014',
    desc: 'ABD CZ 8-stage envelope (block-safe, Q27 wrapper)',
    decl: `float rates[8]; float levels[8];
float current = 0.0f, target = 0.0f, inc = 0.0f;
int stage = 0, remaining = 0, sustainPoint = 2, endPoint = 3;
bool gateHigh = false, active = false;
${Q27}`,
    init: 'for (int i = 0; i < 8; i++) { rates[i] = 0.7f; levels[i] = 0.0f; } current = target = inc = 0.0f; stage = 0; remaining = 0; gateHigh = false; active = false;',
    krate: `rates[0] = clampf(q27f(param_rate1), 0.0f, 1.0f);
rates[1] = clampf(q27f(param_rate2), 0.0f, 1.0f);
rates[2] = clampf(q27f(param_rate3), 0.0f, 1.0f);
rates[3] = clampf(q27f(param_rate4), 0.0f, 1.0f);
rates[4] = clampf(q27f(param_rate5), 0.0f, 1.0f);
rates[5] = clampf(q27f(param_rate6), 0.0f, 1.0f);
rates[6] = clampf(q27f(param_rate7), 0.0f, 1.0f);
rates[7] = clampf(q27f(param_rate8), 0.0f, 1.0f);
levels[0] = clampf(q27f(param_level1), 0.0f, 1.0f);
levels[1] = clampf(q27f(param_level2), 0.0f, 1.0f);
levels[2] = clampf(q27f(param_level3), 0.0f, 1.0f);
levels[3] = clampf(q27f(param_level4), 0.0f, 1.0f);
levels[4] = clampf(q27f(param_level5), 0.0f, 1.0f);
levels[5] = clampf(q27f(param_level6), 0.0f, 1.0f);
levels[6] = clampf(q27f(param_level7), 0.0f, 1.0f);
levels[7] = clampf(q27f(param_level8), 0.0f, 1.0f);
sustainPoint = param_sustain - 1;
endPoint = param_end + 1;
if (endPoint < 1) endPoint = 1; else if (endPoint > 7) endPoint = 7;
bool gate = q27f(inlet_gate) > 0.5f;
bool trig = q27f(inlet_retrig) > 0.5f;
if ((gate && !gateHigh) || (trig && !gateHigh)) { active = true; stage = 0; current = target = 0.0f; remaining = 0; }
else if (!gate && gateHigh && active && sustainPoint >= 0) {
  if (sustainPoint < endPoint) { stage = sustainPoint + 1; remaining = 0; } else active = false;
}
gateHigh = gate;
for (int i = 0; i < BUFSIZE; i++) {
  if (active) {
    if (remaining <= 0) {
      if (stage == sustainPoint && gate) {
        current = target;
      } else if (stage >= endPoint) {
        active = false;
      } else {
        target = levels[stage];
        float sec = 0.002f * powf(2.0f, (1.0f - rates[stage]) * 11.0f);
        int n = (int)(sec * 48000.0f); if (n < 1) n = 1;
        inc = (target - current) / (float)n; remaining = n;
      }
    }
    if (remaining > 0) { current += inc; remaining--; if (remaining == 0) current = target; }
  }
  outlet_out[i] = fq27(clampf(current, 0.0f, 1.0f));
}`,
  },
  mod_seq_16: {
    uuid: 'abd00014-0003-4000-8000-000000000014',
    desc: 'ABD 16-step modulation sequencer (tempo-synced, Q27 wrapper)',
    decl: `float phase = 0.0f, current = 0.5f;
int step = 0, dir = 1;
uint32_t rng = 0x12345678u;
bool resetHigh = false;
${Q27}`,
    init: 'phase = 0.0f; current = 0.5f; step = 0; dir = 1; resetHigh = false;',
    krate: `float steps[16];
steps[0] = clampf(q27f(param_step1), 0.0f, 1.0f);
steps[1] = clampf(q27f(param_step2), 0.0f, 1.0f);
steps[2] = clampf(q27f(param_step3), 0.0f, 1.0f);
steps[3] = clampf(q27f(param_step4), 0.0f, 1.0f);
steps[4] = clampf(q27f(param_step5), 0.0f, 1.0f);
steps[5] = clampf(q27f(param_step6), 0.0f, 1.0f);
steps[6] = clampf(q27f(param_step7), 0.0f, 1.0f);
steps[7] = clampf(q27f(param_step8), 0.0f, 1.0f);
steps[8] = clampf(q27f(param_step9), 0.0f, 1.0f);
steps[9] = clampf(q27f(param_step10), 0.0f, 1.0f);
steps[10] = clampf(q27f(param_step11), 0.0f, 1.0f);
steps[11] = clampf(q27f(param_step12), 0.0f, 1.0f);
steps[12] = clampf(q27f(param_step13), 0.0f, 1.0f);
steps[13] = clampf(q27f(param_step14), 0.0f, 1.0f);
steps[14] = clampf(q27f(param_step15), 0.0f, 1.0f);
steps[15] = clampf(q27f(param_step16), 0.0f, 1.0f);
int len = param_length + 1; if (len < 1) len = 1; else if (len > 16) len = 16;
int mode = param_mode;
int motion = param_motion;
static const float stepsPerBeat[16] = { 12.0f, 8.0f, 6.0f, 4.0f, 3.0f, 2.6666667f, 2.0f, 1.5f,
  1.3333333f, 1.0f, 0.75f, 0.6666667f, 0.5f, 0.375f, 0.3333333f, 0.25f };
float spb = stepsPerBeat[param_rate & 15];
float inc = (spb * 2.0f) / 48000.0f;
bool rst = q27f(inlet_reset) > 0.5f;
if (rst && !resetHigh) { phase = 0.0f; step = 0; dir = 1; }
resetHigh = rst;
for (int i = 0; i < BUFSIZE; i++) {
  phase += inc;
  if (phase >= 1.0f) {
    phase -= 1.0f;
    if (mode == 1) { step = (step - 1 + len) % len; }
    else if (mode == 2) {
      step += dir;
      if (step >= len - 1) { step = len - 1; dir = -1; }
      else if (step < 0) { step = 0; dir = 1; }
    } else if (mode == 3) {
      rng ^= rng << 13u; rng ^= rng >> 17u; rng ^= rng << 5u;
      step = (int)(rng % (uint32_t)len);
    } else { step = (step + 1) % len; }
  }
  float target = steps[step];
  if (motion == 1) current += (target - current) * 0.01f; else current = target;
  outlet_cv[i] = fq27(clampf(current, 0.0f, 1.0f));
}`,
  },
};
