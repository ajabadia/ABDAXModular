export const hashPortId = (id) => {
  const text = String(id || '');
  if (!text || text === '*') return 0n;
  let hash = 1469598103934665603n;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i) & 0xFF);
    hash = BigInt.asUintN(64, hash * 1099511628211n);
  }
  return hash;
};

const midiBytesFor = (ev) => {
  const channel = Math.max(0, Math.min(15, (Number(ev.channel) || 1) - 1));
  const value7 = Math.max(0, Math.min(127, Math.round((Number(ev.value) || 0) * 127)));
  const note = Math.max(0, Math.min(127, Number(ev.note) || 0));
  const cc = Math.max(0, Math.min(127, Number(ev.controller) || 0));
  switch (Number(ev.kind)) {
    case 1: return [0x90 | channel, note, Math.max(1, value7)];
    case 2: return [0x80 | channel, note, 0];
    case 3: return [0xB0 | channel, 123, 0];
    case 4: { const bend = Math.max(0, Math.min(16383, Math.round(8192 + (Number(ev.value) || 0) * 8191))); return [0xE0 | channel, bend & 0x7F, (bend >> 7) & 0x7F]; }
    case 5: return [0xB0 | channel, 1, value7];
    case 6: return [0xB0 | channel, cc, value7];
    default: return null;
  }
};

export const routeMidiOut = (midiAccess, events) => {
  const outputs = Array.from(midiAccess?.outputs?.values?.() || []);
  if (!outputs.length) return;
  for (const ev of events) {
    const bytes = midiBytesFor(ev);
    if (!bytes) continue;
    const hash = BigInt(`0x${ev.portHash || '0'}`);
    const targets = hash === 0n ? outputs : outputs.filter((out) => hashPortId(out.id) === hash);
    for (const out of targets) {
      try { out.send(bytes); } catch { /* device disconnected */ }
    }
  }
};
