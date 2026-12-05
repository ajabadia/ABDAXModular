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

    if (sec === '[KnobMapDump]' && hwIdx >= 0 && hwIdx <= 17) {
      if (hwIdx <= 15 && !macros[`macro_${hwIdx + 1}`]) macros[`macro_${hwIdx + 1}`] = { instanceId: t.instanceId, paramId: t.paramId };
      const slotIdx = 4 + hwIdx;
      const slot = deckSlots[slotIdx];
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
