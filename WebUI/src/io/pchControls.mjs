const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

const resolveTarget = (area, modIdx, paramIdx, keyToInstance, paramsByKey) => {
  if (area !== 0 && area !== 1) return null;
  const key = `${area}:${modIdx}`;
  const hit = keyToInstance.get(key);
  if (!hit) return null;
  const rule = hit.def?.params?.[paramIdx];
  if (!rule || !rule[0]) return null;
  const rawVals = paramsByKey?.get?.(key);
  const base01 = Array.isArray(rawVals) && Number.isFinite(rawVals[paramIdx]) ? clamp01(rawVals[paramIdx] / 127) : 0.5;
  return { instanceId: hit.instances[0], paramId: rule[0], base01 };
};

const morphRangeTarget = (t, range) => {
  const end01 = clamp01(t.base01 + range / 127);
  return {
    paramId: `${t.instanceId}:${t.paramId}`,
    min: Math.min(t.base01, end01),
    max: Math.max(t.base01, end01),
    invert: range < 0,
  };
};


// KeyQuant G1: 12 notas activas p1..p12 -> quantizer. Elige la escala/tónica conocida más cercana.
const QUANT_SCALES = [0x0fff, 0x0ab5, 0x05ad, 0x0295]; // chromatic, major, minor, pentatonic (DSP)
const pop12 = (v) => { let n = v & 0x0fff; let c = 0; while (n) { n &= n - 1; c++; } return c; };
const rot12 = (v, n) => ((v << n) | (v >> (12 - n))) & 0x0fff;
export function keyQuantToQuantizer(rawVals = []) {
  let active = 0; const noteVals = rawVals.length >= 13 ? rawVals.slice(1, 13) : rawVals.slice(0, 12); // KeyQuant p0=range; p1..p12=notas
  for (let note = 0; note < 12; note++) if (Number(noteVals[note] ?? 0) > 0) active |= 1 << note;
  let best = { scale: 0, tonic: 0, score: Infinity }; if (!active) return { scale: 0, tonic: 0 };
  for (let scale = 0; scale < QUANT_SCALES.length; scale++) for (let tonic = 0; tonic < 12; tonic++) {
    const candidate = rot12(QUANT_SCALES[scale], tonic); const score = pop12(active ^ candidate); if (score < best.score) best = { scale, tonic, score };
    if (score === 0) return { scale, tonic };
  }
  return { scale: best.scale, tonic: best.tonic };
}

export function extractPchControls(pchText, keyToInstance, paramsByKey = null) {
  const lines = String(pchText ?? '').replace(/\r\n?/g, '\n').split('\n');
  const macros = {};
  const bindings = [];
  const deckSlots = Array.from({ length: 22 }, (_, index) => ({ index, enabled: false, label: '', bipolar: false, targets: [] }));
  const deckValues = {};
  let sec = '';
  let morphHeadDone = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('[')) { sec = line.startsWith('[/') ? '' : line; morphHeadDone = false; continue; }
    const nums = line.split(/\s+/).map(Number);
    if (nums.some((n) => !Number.isFinite(n))) continue;

    if (sec === '[MorphMapDump]') {
      if (!morphHeadDone && nums.length >= 4) {
        morphHeadDone = true;
        for (let m = 0; m < 4; m++) deckValues[`slot:${m}`] = clamp01(nums[m] / 127);
        if (nums.length <= 4) continue;
      }
      for (let i = 0; i + 4 < nums.length; i += 5) {
        const [area, modIdx, paramIdx, mIdx, range] = nums.slice(i, i + 5);
        if (mIdx < 0 || mIdx > 3) continue;
        const t = resolveTarget(area, modIdx, paramIdx, keyToInstance, paramsByKey);
        if (!t) continue;
        const slot = deckSlots[mIdx];
        slot.enabled = true;
        slot.label ||= `MORPH ${mIdx + 1}`;
        const tgt = morphRangeTarget(t, range);
        if (!slot.targets.some((x) => x.paramId === tgt.paramId)) slot.targets.push(tgt);
      }
      continue;
    }

    if ((sec !== '[KnobMapDump]' && sec !== '[CtrlMapDump]') || nums.length < 4) continue;
    const [area, modIdx, paramIdx, hwIdx] = nums;
    const t = resolveTarget(area, modIdx, paramIdx, keyToInstance, paramsByKey);
    if (!t) continue;

    if (sec === '[KnobMapDump]' && hwIdx >= 0 && hwIdx <= 19) {
      if (hwIdx <= 19 && !macros[`macro_${hwIdx + 1}`]) macros[`macro_${hwIdx + 1}`] = { instanceId: t.instanceId, paramId: t.paramId };
      const slotIdx = 4 + hwIdx;
      const slot = deckSlots[slotIdx];
      // El mando 19 no cabe en un mando de 4 morph + 18 knobs: el macro ya quedo arriba y el
      // slot de deck se omite en vez de tumbar el import entero.
      if (!slot) continue;
      if (!slot.enabled) {
        slot.enabled = true;
        slot.label = t.paramId.slice(0, 14).toUpperCase();
        slot.targets = [{ paramId: `${t.instanceId}:${t.paramId}`, min: 0, max: 1, invert: false }];
        deckValues[`slot:${slotIdx}`] = t.base01;
      }
    } else if (sec === '[CtrlMapDump]' && hwIdx >= 0 && hwIdx <= 127) {
      bindings.push({ cc: hwIdx, channel: null, target: { kind: 'param', id: `${t.instanceId}:${t.paramId}` } });
    }
  }

  const hasDeck = deckSlots.some((s) => s.enabled);
  const needed = deckSlots.some((s, i) => i >= 16 && s.enabled) ? 22 : (deckSlots.some((s, i) => i >= 10 && s.enabled) ? 16 : 10);
  const deck = hasDeck ? {
    map: { version: 1, engineId: 'abd_modular_rack', macros: deckSlots.slice(0, needed), xyPad: { enabled: false, x: null, y: null, labels: ['Y+', 'X+', 'Y-', 'X-'] } },
    values: deckValues,
  } : null;

  return { macros, deck, midiLearn: bindings.length ? { version: 1, bindings } : null };
}
