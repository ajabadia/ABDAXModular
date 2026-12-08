/** Estimador puro de carga Axoloti/Ksoloti (STM32F427 @ 168 MHz, 8 MB SDRAM). */
const SDRAM_LIMIT_MB = 8;
const DSP_SAFE_PCT = 85;

// % CPU aproximado por modulo (1 voz) segun familia/objeto .axo.
const FAMILY_DSP = { osc: 5.5, filter: 4.0, env: 0.8, lfo: 0.6, vca: 0.7, fx: 6.5, utility: 0.5, mixer: 0.5, io: 0.2, sequencer: 1.0, telemetry: 0.1, sampler: 6.0 };
const OBJECT_DSP = [
  [/brds|supersaw|wavetable|harmonic|formant|plucked|struck|vosim|fm|sinesync/, 7.5],
  [/osc\//, 5.0], [/filter\/(vcf|ladder|multimode|svf|eq)/, 4.5], [/filter\//, 3.0],
  [/reverb|convolution|granular|shimmer|combulator/, 14.0], [/delay|echo/, 8.0],
  [/chorus|phaser|flanger|ensemble|rotary/, 5.0], [/dist|drive|wavefold|shaper|crusher|soft|rectifier|downsample/, 3.0],
  [/env\//, 0.8], [/lfo\//, 0.6], [/gain|vca/, 0.7], [/midi\//, 0.2], [/audio\//, 0.2],
  [/mix|math|conv|logic|mux|sel|timer|pulse|rand|noise|samplehold|quant|harmony/, 0.4],
];
const FAMILY_SDRAM = { fx: 0.08, sampler: 1.0, osc: 0.01, filter: 0.01, env: 0, lfo: 0, vca: 0, utility: 0, mixer: 0, io: 0, sequencer: 0, telemetry: 0 };
const OBJECT_SDRAM = [
  [/reverb|convolution/, 1.5], [/granular|shimmer/, 2.0], [/delay|echo/, 0.5],
  [/sampler|sample|table|wavetable/, 1.0], [/chorus|flanger|ensemble|rotary/, 0.12],
];
// Familias que escalan por voz de polifonia; FX/utilidades/globales quedan en 1x.
const VOICE_FAMILIES = new Set(['osc', 'filter', 'env', 'vca', 'lfo', 'sampler']);

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const matchWeight = (rules, text, fallback) => { for (const [re, w] of rules) if (re.test(text)) return w; return fallback; };

const inferFamily = (obj, id) => {
  const t = `${obj} ${id}`.toLowerCase();
  if (/osc|vco|wavetable|supersaw|brds|harmonic|formant|plucked|struck|vosim|fm|sinesync|drone/.test(t)) return 'osc';
  if (/filter|vcf|svf|ladder|hpf|lpf|eq|notch|resonat/.test(t)) return 'filter';
  if (/env|adsr/.test(t)) return 'env';
  if (/lfo/.test(t)) return 'lfo';
  if (/\bvca\b|gain\/vca|amp/.test(t)) return 'vca';
  if (/reverb|delay|echo|chorus|phaser|flanger|dist|drive|shaper|crusher|granular|shimmer|comb|rotary|ensemble|ring|pitch|vocoder|resonator|convolution|cabinet|ducker|enhancer/.test(t)) return 'fx';
  if (/sampler|sample|player/.test(t)) return 'sampler';
  if (/midi|audio\/(in|out)/.test(t)) return 'io';
  if (/mix|pan|xfade/.test(t)) return 'mixer';
  if (/seq|clock|trig|tempo/.test(t)) return 'sequencer';
  return 'utility';
};

const moduleWeight = (spec) => {
  const obj = String(spec?.export?.axoloti?.object || '');
  const id = String(spec?.id || '');
  const family = inferFamily(obj, id);
  const text = `${obj} ${id}`.toLowerCase();
  return {
    dsp: matchWeight(OBJECT_DSP, text, FAMILY_DSP[family] ?? 1.0),
    sdramMb: matchWeight(OBJECT_SDRAM, text, FAMILY_SDRAM[family] ?? 0.01),
    voice: VOICE_FAMILIES.has(family), family,
  };
};

const readVoices = (patch) => {
  const meta = Number(patch?.engine?.polyphonyVoices);
  if (Number.isFinite(meta) && meta >= 1) return clamp(Math.round(meta), 1, 64);
  const midi = (patch?.rack?.modules || []).find((m) => m?.moduleId === 'midi_cv');
  const v = Number(midi?.params?.voices);
  return Number.isFinite(v) && v >= 1 ? clamp(Math.round(v), 1, 64) : 1;
};

const computeForVoices = (items, voices) => {
  let dsp = 0; let sdramMb = 0;
  for (const it of items) { const f = it.voice ? voices : 1; dsp += it.dsp * f; sdramMb += it.sdramMb * f; }
  return { dspPct: Math.round(dsp * 10) / 10, sdramMb: Math.round(sdramMb * 100) / 100 };
};

/**
 * Estima carga DSP/SDRAM para Axoloti (8 MB SDRAM).
 * Solo cuenta modulos exportables (portable); ignora desktop_only y visual_thru.
 * Los modulos de familia de voz (osc/filter/env/vca/lfo/sampler) escalan por
 * polyphonyVoices; FX/utilidades/globales cuentan 1x (criterio documentado).
 */
export function estimateAxolotiLoad({ patch, catalog, axpProfile = 'stock' } = {}) {
  const specsById = catalog instanceof Map ? catalog : new Map(Object.entries(catalog || {}));
  const modules = patch?.rack?.modules || [];
  const voices = readVoices(patch);
  const items = [];
  let portableCount = 0; let desktopOnlyCount = 0; let visualThruCount = 0;
  for (const inst of modules) {
    const spec = specsById.get(inst?.moduleId);
    if (!spec) continue;
    const profile = spec?.export?.profile || 'desktop_only';
    if (profile === 'desktop_only') { desktopOnlyCount += 1; continue; }
    if (profile === 'visual_thru') { visualThruCount += 1; continue; }
    portableCount += 1;
    items.push({ instanceId: inst.instanceId, moduleId: inst.moduleId, ...moduleWeight(spec) });
  }
  if (portableCount === 0) {
    const incompatible = desktopOnlyCount > 0 || visualThruCount > 0 || modules.length === 0;
    return { axpProfile, voices, portableCount, desktopOnlyCount, visualThruCount,
      dspPct: 0, sdramMb: 0, sdramLimitMb: SDRAM_LIMIT_MB, dspSafePct: DSP_SAFE_PCT,
      maxVoicesSafe: 0, risk: incompatible ? 'incompatible' : 'ok', modules: [] };
  }
  const { dspPct, sdramMb } = computeForVoices(items, voices);
  let maxVoicesSafe = 0;
  for (let v = 1; v <= 64; v += 1) {
    const r = computeForVoices(items, v);
    if (r.dspPct <= DSP_SAFE_PCT && r.sdramMb <= SDRAM_LIMIT_MB) maxVoicesSafe = v; else break;
  }
  let risk = 'ok';
  if (dspPct > 100 || sdramMb > SDRAM_LIMIT_MB) risk = 'overload';
  else if (dspPct > DSP_SAFE_PCT || sdramMb > SDRAM_LIMIT_MB * 0.85 || maxVoicesSafe < voices) risk = 'tight';
  return { axpProfile, voices, portableCount, desktopOnlyCount, visualThruCount,
    dspPct, sdramMb, sdramLimitMb: SDRAM_LIMIT_MB, dspSafePct: DSP_SAFE_PCT,
    maxVoicesSafe, risk,
    modules: items.map(({ instanceId, moduleId, dsp, sdramMb: s, voice, family }) => ({ instanceId, moduleId, dsp, sdramMb: s, voice, family })) };
}