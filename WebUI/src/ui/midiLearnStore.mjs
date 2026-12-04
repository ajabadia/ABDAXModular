const targetKey = (t) => (t?.kind === 'deck' ? `deck:${t.slotIdx}` : `param:${t?.id || ''}`);

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

const validTarget = (t) => {
  if (!t || typeof t !== 'object') return null;
  if (t.kind === 'param' && typeof t.id === 'string' && t.id.includes(':')) {
    return { kind: 'param', id: t.id };
  }
  if (t.kind === 'deck' && Number.isInteger(Number(t.slotIdx)) && Number(t.slotIdx) >= 0) {
    return { kind: 'deck', slotIdx: Number(t.slotIdx) };
  }
  return null;
};

export function mountAbdmMidiLearn({ audioCtrl, onNotice } = {}) {
  let bindings = [];
  let armed = null;

  const notify = (msg) => onNotice?.(msg);

  const findBinding = (target) => {
    const key = targetKey(target);
    return bindings.find((b) => targetKey(b.target) === key) || null;
  };

  const unlearn = (target) => {
    const key = targetKey(target);
    const prev = bindings.length;
    bindings = bindings.filter((b) => targetKey(b.target) !== key);
    if (bindings.length !== prev) notify('MIDI CC desasignado');
  };

  const armLearn = (target, label = '') => {
    const clean = validTarget(target);
    if (!clean) return false;
    if (armed && targetKey(armed.target) === targetKey(clean)) {
      armed = null;
      notify('MIDI Learn cancelado');
      return false;
    }
    armed = { target: clean, label: label || clean.id || `Slot ${clean.slotIdx + 1}` };
    notify(`MIDI Learn activo para ${armed.label}: mueve un potenciómetro CC...`);
    return true;
  };

  const applyBinding = (b, value01) => {
    const v = clamp01(value01);
    if (b.target.kind === 'deck') {
      window.__abdmSurfaces?.deck?.setSlotValue?.(b.target.slotIdx, v);
      return;
    }
    const [instanceId, paramId] = b.target.id.split(':');
    const ctrls = [...document.querySelectorAll(`[data-param-id="${b.target.id}"]`)];
    const first = ctrls[0];
    const realVal = first?._fromNorm ? first._fromNorm(v) : v;
    const moduleId = first?.closest?.('[data-instance-id]')?.dataset?.moduleId || '';
    for (const c of ctrls) c?._syncExternal?.(realVal);
    if (instanceId && paramId) audioCtrl?.setParam?.(instanceId, moduleId, paramId, realVal);
  };

  const onCc = (ev) => {
    if (!ev || !Number.isFinite(ev.cc)) return;
    const cc = ev.cc & 0x7F;
    const channel = ev.channel == null ? 0 : (ev.channel & 0x0F);
    if (armed) {
      const key = targetKey(armed.target);
      bindings = bindings.filter((b) => targetKey(b.target) !== key);
      bindings.push({ cc, channel, target: armed.target });
      notify(`Asignado CC ${cc} (Ch ${channel + 1}) -> ${armed.label}`);
      armed = null;
      return;
    }
    for (const b of bindings) {
      if (b.cc === cc && (b.channel == null || b.channel === channel)) {
        applyBinding(b, ev.value01);
      }
    }
  };

  audioCtrl?.bridge?.onMidiCc?.(onCc);

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && armed) {
      armed = null;
      notify('MIDI Learn cancelado');
    }
  });

  (window.__abdmSurfaces ??= {}).midiLearn = {
    exportState: () => ({
      version: 1,
      bindings: bindings.map((b) => ({ cc: b.cc, channel: b.channel, target: { ...b.target } })),
    }),
    importState: (s) => {
      armed = null;
      const list = Array.isArray(s?.bindings) ? s.bindings : [];
      bindings = list.map((b) => {
        const t = validTarget(b?.target);
        if (!t || !Number.isFinite(Number(b?.cc))) return null;
        const ch = b.channel == null ? null : (Number(b.channel) & 0x0F);
        return { cc: Number(b.cc) & 0x7F, channel: ch, target: t };
      }).filter(Boolean);
    },
  };

  window.__abdmArmMidiLearn = armLearn;
  window.__abdmUnlearnMidi = unlearn;
  window.__abdmGetMidiBinding = findBinding;

  return { armLearn, unlearn, findBinding };
}
