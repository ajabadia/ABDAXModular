// Helpers Q27 compartidos por los cuerpos .axo del pack ABD.
export const Q27 = `static inline float q27f(int32_t v) { return (float)v * (1.0f / 134217728.0f); }
static inline int32_t fq27(float v) {
  if (v > 0.9999f) v = 0.9999f; else if (v < -0.9999f) v = -0.9999f;
  return (int32_t)(v * 134217728.0f);
}
static inline float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }`;
