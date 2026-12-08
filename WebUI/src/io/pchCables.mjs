// Resuelve [CableDump], inserta modulos auxiliares G1 y aplica un cable por entrada.
const idOf = (end) => `${end.instance}.${end.port}`;
const copy = (end) => ({ instance: end.instance, port: end.port });
const append = (map, key, value) => { const list = map.get(key) ?? []; list.push(value); map.set(key, list); };

export function wireCables(rows, endpoint, { originOfInstance = () => null, existingInstanceIds = [] } = {}) {
  const feed = new Map(); const omitted = []; const percOscAmps = new Map(); const seriesAmps = new Map(); const auxiliaryModules = [];
  const usedIds = new Set(existingInstanceIds); const pending = []; let count = 0; let mixerSeq = 0; let vcaSeq = 0;

  const mark = (c, reason) => omitted.push({ cable: c, reason });
  const add = (src, dst) => {
    const key = idOf(dst); const slot = feed.get(key) ?? { dst: copy(dst), sources: [] }; slot.sources.push(copy(src)); feed.set(key, slot); return true;
  };
  const auxId = (kind) => { const seq = kind === 'mixer' ? () => ++mixerSeq : () => ++vcaSeq; let id; do id = `pch_${kind}_${seq()}`; while (usedIds.has(id)); usedIds.add(id); return id; };
  const newVca = () => { const instanceId = auxId('vca'); auxiliaryModules.push({ instanceId, moduleId: 'vca', skin: 'inherit', lockCustomSkin: false, params: { gain: 1, cv_amount: 1, curve: 0 }, hp: 8, pinned: false }); return instanceId; };
  const newMixer = () => { const instanceId = auxId('mixer'); auxiliaryModules.push({ instanceId, moduleId: 'mixer', skin: 'inherit', lockCustomSkin: false, params: { gain_1: 1, gain_2: 1, gain_3: 1, gain_4: 1, master: 1, dc_coupling: 0 }, hp: 8, pinned: false }); return instanceId; };
  const rewriteSource = (from, to, skipKeys = []) => { for (const [key, slot] of feed) { if (skipKeys.includes(key)) continue; slot.sources = slot.sources.map((s) => s.instance === from.instance && s.port === from.port ? copy(to) : s); } };

  const addMixerGroup = (sources, dst) => {
    if (!sources.length) return; if (sources.length === 1) { add(sources[0], dst); return; }
    if (sources.length <= 4) { const m = newMixer(); sources.forEach((s, i) => add(s, { instance: m, port: `in_${i + 1}` })); add({ instance: m, port: 'out' }, dst); return; }
    let remaining = sources.slice(4); const first = newMixer(); sources.slice(0, 4).forEach((s, i) => add(s, { instance: first, port: `in_${i + 1}` })); let lastOut = { instance: first, port: 'out' };
    while (remaining.length) { // mixers en cadena: primer mixer lleno; los siguientes llevan salida + hasta 3 entradas
      const m = newMixer(); add(lastOut, { instance: m, port: 'in_1' }); remaining.splice(0, 3).forEach((s, i) => add(s, { instance: m, port: `in_${i + 2}` })); lastOut = { instance: m, port: 'out' };
    }
    add(lastOut, dst);
  };
  const ends = (c) => ({ first: { area: c.area, mod: c.srcMod, pin: c.srcPin }, second: { area: c.area, mod: c.dstMod, pin: c.dstPin } });
  const direct = (c, srcEnd, dstEnd) => {
    const src = endpoint(srcEnd, 'out'); const dst = endpoint(dstEnd, 'in'); if (!src || !dst) { mark(c, 'conector G1 sin equivalente'); return; }
    if (dst.port === 'amp' && originOfInstance(dst.instance) === 'edrum_kick') { append(percOscAmps, dst.instance, src); return; }
    if (dst.port === 'cv' && ['env_ad', 'env_ahd'].includes(originOfInstance(dst.instance))) { append(seriesAmps, dst.instance, src); return; }
    add(src, dst);
  };

  for (const c of rows) {
    const { first, second } = ends(c); const firstIsOut = c.srcType === 1; const secondIsOut = c.dstType === 1;
    if (firstIsOut !== secondIsOut) { if (firstIsOut) direct(c, first, second); else direct(c, second, first); continue; }
    if (!firstIsOut) { // cadena entrada-entrada, resolver cuando una ya tiene fuente
      const firstIn = endpoint(first, 'in'); const secondIn = endpoint(second, 'in');
      if (firstIn && secondIn) { pending.push([firstIn, secondIn, c]); continue; }
      const asOut = endpoint(second, 'out'); const asDst = endpoint(first, 'in'); if (asOut && asDst) { add(asOut, asDst); continue; } mark(c, 'conector G1 sin equivalente'); continue;
    }
    const aOut = endpoint(first, 'out'); const bIn = endpoint(second, 'in'); if (aOut && bIn) { add(aOut, bIn); continue; }
    const bOut = endpoint(second, 'out'); const aIn = endpoint(first, 'in'); if (bOut && aIn) { add(bOut, aIn); continue; } mark(c, 'conector G1 sin equivalente');
  }

  const done = new Set();
  for (let pass = 0; pass <= pending.length && done.size < pending.length; pass++) {
    for (const [firstIn, secondIn, c] of pending) { if (done.has(c)) continue; const fedFirst = feed.get(idOf(firstIn))?.sources[0]; const fedSecond = feed.get(idOf(secondIn))?.sources[0]; const src = fedFirst ?? fedSecond; if (!src) continue; add(src, fedFirst ? secondIn : firstIn); done.add(c); }
  }
  for (const [, , c] of pending) if (!done.has(c)) mark(c, 'cadena entrada-entrada sin fuente');

  // PercOsc.amp -> VCA(amp.out->in, amp_src->cv, PercOsc.out->vca.in, resto PercOsc.out->vca.out)
  for (const [instance, ampSources] of percOscAmps) {
    const vca = newVca(); const percOut = { instance, port: 'out' }; const vcaIn = { instance: vca, port: 'in' }; const vcaCv = { instance: vca, port: 'cv' }; const vcaOut = { instance: vca, port: 'out' };
    add(percOut, vcaIn); addMixerGroup(ampSources, vcaCv); rewriteSource(percOut, vcaOut, [idOf(vcaIn)]);
  }
  // AD-Env/AHD amp cuando vca1.cv ya tiene env: segundo VCA en serie; env sigue en vca1.cv.
  for (const [vca1, ampSources] of seriesAmps) {
    const vca2 = newVca(); const vca1Out = { instance: vca1, port: 'out' }; const vca2In = { instance: vca2, port: 'in' }; const vca2Cv = { instance: vca2, port: 'cv' }; const vca2Out = { instance: vca2, port: 'out' };
    add(vca1Out, vca2In); addMixerGroup(ampSources, vca2Cv); rewriteSource(vca1Out, vca2Out, [idOf(vca2In), idOf(vca2Cv)]);
  }
  // Colisiones restantes: mixers automaticos de hasta 4 entradas y encadenamiento.
  for (const key of [...feed.keys()]) { const slot = feed.get(key); if (!slot || slot.sources.length <= 1) continue; const sources = slot.sources.map(copy); const dst = copy(slot.dst); feed.delete(key); addMixerGroup(sources, dst); }

  const cables = []; for (const slot of feed.values()) for (const src of slot.sources) cables.push({ id: `pch_c_${++count}`, from: copy(src), to: copy(slot.dst), normalled: false });
  return { cables, omitted, auxiliaryModules };
}
