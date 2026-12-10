export const NO_SIGNAL = 'NO SIGNAL';
export const MAX_CHANNELS = 16;

const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const num = (value) => finite(value).toFixed(3).replace(/\.?0+$/, '').replace(/^-0$/, '0') || '0';
const channelsOf = (snapshot = {}) => Math.max(1, Math.min(MAX_CHANNELS, Math.round(finite(snapshot.activeChannels ?? snapshot.channels, 1))));
const typeOf = (options = {}) => String(options.type ?? options.portType ?? 'cv').toLowerCase();

export function inferSignalUnit(options = {}) {
  if (options.unit) return String(options.unit);
  const type = typeOf(options);
  if (type === 'audio') return 'dBFS';
  if (type === 'gate' || type === 'trig') return '0/1';
  return 'V';
}

export function formatSignalValue(snapshot = {}, options = {}) {
  if (snapshot.valid === false) return NO_SIGNAL;
  const type = typeOf(options);
  const unit = inferSignalUnit(options);
  const channels = channelsOf(snapshot);
  const suffix = channels === 1 ? '[1 ch]' : `[POLY ${channels} ch]`;
  let value;
  if (type === 'audio') {
    const amplitude = Math.abs(finite(snapshot.peak ?? snapshot.value));
    value = amplitude <= 0 ? '-inf' : num(20 * Math.log10(amplitude));
  } else if (type === 'gate' || type === 'trig') {
    value = finite(snapshot.value) > 0.5 ? '1' : '0';
  } else {
    value = num(snapshot.value);
  }
  return `${value} ${unit} ${suffix}`;
}

export function formatSignalState({ snapshot = null, audioRunning = true, ...options } = {}) {
  const channels = channelsOf(snapshot ?? {});
  if (!audioRunning || !snapshot?.valid) return { state: 'no-signal', value: NO_SIGNAL, channels, unit: inferSignalUnit(options) };
  return { state: 'live', value: formatSignalValue(snapshot, options), channels, unit: inferSignalUnit(options), peak: finite(snapshot.peak), rawValue: finite(snapshot.value) };
}
