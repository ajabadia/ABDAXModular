/** FFT radix-2 + espectro logaritmico en Canvas; sin dependencias ni acceso a audio. */

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const DB_MIN = -96, DB_MAX = 0;
const FREQ_MIN = 20, FREQ_MAX = 20000;

function bitReverseCopy(real, imag) {
  const n = real.length;
  let j = 0;
  for (let i = 1; i < n; i += 1) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [real[i], real[j]] = [real[j], real[i]]; [imag[i], imag[j]] = [imag[j], imag[i]]; }
  }
}

function fft(real, imag) {
  const n = real.length;
  bitReverseCopy(real, imag);
  for (let size = 2; size <= n; size *= 2) {
    const half = size >> 1;
    const angle = (-2 * Math.PI) / size;
    for (let base = 0; base < n; base += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = Math.cos(angle * k), wi = Math.sin(angle * k);
        const i = base + k, j = i + half;
        const tr = real[j] * wr - imag[j] * wi;
        const ti = real[j] * wi + imag[j] * wr;
        real[j] = real[i] - tr; imag[j] = imag[i] - ti;
        real[i] += tr; imag[i] += ti;
      }
    }
  }
}

export function computeMagnitudeDb(samples, fftSize = 512) {
  const n = Number.isFinite(Number(fftSize)) ? Math.floor(Number(fftSize)) : 512;
  if (n < 2 || (n & (n - 1)) !== 0) throw new Error('fftSize debe ser potencia de dos >= 2');
  const real = new Float32Array(n), imag = new Float32Array(n);
  const input = samples ?? [];
  for (let i = 0; i < n; i += 1) {
    const value = Number.isFinite(Number(input[i])) ? Number(input[i]) : 0;
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); // Hann periodica
    real[i] = value * window;
  }
  fft(real, imag);
  const out = new Float32Array(n / 2);
  const amplitudeScale = 4 / n; // Hann coherent gain = 0.5; seno full-scale -> 0 dB
  for (let i = 0; i < out.length; i += 1) {
    const magnitude = Math.hypot(real[i], imag[i]) * amplitudeScale;
    const db = 20 * Math.log10(Math.max(1e-12, magnitude));
    out[i] = clamp(Number.isFinite(db) ? db : DB_MIN, DB_MIN, DB_MAX);
  }
  return out;
}

export function drawFftSpectrum(ctx, { magnitudesDb = [], width = 0, height = 0, sampleRate = 48000 } = {}) {
  if (!ctx || !(width > 0) || !(height > 0)) return;
  const sr = Number.isFinite(Number(sampleRate)) && Number(sampleRate) > 0 ? Number(sampleRate) : 48000;
  ctx.clearRect(0, 0, width, height);
  ctx.strokeStyle = 'currentColor'; ctx.lineWidth = 1;
  const dbLines = [0, -12, -24, -48, -72, -96];
  const dbToY = (db) => height * (1 - (clamp(db, DB_MIN, DB_MAX) - DB_MIN) / (DB_MAX - DB_MIN));
  for (const db of dbLines) { const y = dbToY(db); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke(); }
  const logMin = Math.log10(FREQ_MIN), logMax = Math.log10(FREQ_MAX);
  const freqToX = (freq) => width * (Math.log10(clamp(freq, FREQ_MIN, FREQ_MAX)) - logMin) / (logMax - logMin);
  const freqs = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
  for (const freq of freqs) { const x = freqToX(freq); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke(); }
  const bins = magnitudesDb?.length ?? 0;
  if (!bins) return;
  const binHz = sr / (bins * 2);
  const points = [];
  for (let i = 1; i < bins; i += 1) {
    const freq = i * binHz;
    if (freq < FREQ_MIN || freq > FREQ_MAX) continue;
    const raw = Number(magnitudesDb[i]); const db = clamp(Number.isFinite(raw) ? raw : DB_MIN, DB_MIN, DB_MAX);
    points.push([freqToX(freq), dbToY(db)]);
  }
  if (!points.length) return;
  ctx.lineWidth = 1.25; ctx.beginPath();
  points.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.stroke();
}
