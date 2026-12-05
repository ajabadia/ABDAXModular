import { createModalDialog } from '@abdsynths/shared/components';
import { getAbdmRoutingState, setInstanceAudioPair, setInstanceMidiRoute, setSurfaceRoute } from './routingStore.mjs';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';

const AUDIO_PAIRS = [
  { key: 'routing.pair12', pair: [0, 1] },
  { key: 'routing.pair34', pair: [2, 3] },
  { key: 'routing.pair56', pair: [4, 5] },
  { key: 'routing.pair78', pair: [6, 7] },
];

const selCss = 'padding:4px 6px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';

const mkRow = (label, controls) => {
  const r = document.createElement('div');
  r.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--color-panel-border-dim);border-radius:4px;background:var(--color-panel-surface);font-size:12px;';
  const lbl = document.createElement('span');
  lbl.style.cssText = 'flex:1;font-weight:500;';
  lbl.textContent = label;
  r.append(lbl, ...controls);
  return r;
};

const mkSel = (options, current, onChange) => {
  const s = document.createElement('select');
  s.style.cssText = selCss;
  for (const [val, text] of options) {
    const o = document.createElement('option');
    o.value = String(val);
    o.textContent = text;
    o.selected = String(val) === String(current);
    s.appendChild(o);
  }
  s.addEventListener('change', () => onChange(s.value));
  return s;
};

export function openRoutingModal({ getRackState, audioCtrl } = {}) {
  const rack = getRackState?.() || {};
  const modules = (rack.modules?.length ? rack.modules : document.getElementById('rack-mount')?.__abdmModules) || [];

  let unsubLocale = () => {};
  const shell = createModalDialog({
    title: t('routing.title'),
    badge: t('routing.badge'),
    size: 'lg',
    onClose: () => unsubLocale(),
  });
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;max-height:62vh;overflow-y:auto;';

  const addSection = (title) => {
    const h = document.createElement('div');
    h.style.cssText = 'font-size:11px;font-weight:700;text-transform:uppercase;opacity:0.75;margin-top:4px;';
    h.textContent = title;
    wrap.appendChild(h);
  };

  const render = () => {
    const state = getAbdmRoutingState();
    const midiDevs = audioCtrl?.bridge?.getMidiDevices?.() || { inputs: [], outputs: [] };
    wrap.replaceChildren();

    const midiMods = modules.filter((m) => m.moduleId === 'midi_cv');
    addSection(t('routing.inputsSection'));
    if (!midiMods.length) {
      wrap.appendChild(mkRow(t('routing.noneIn'), []));
    } else {
      const portOpts = [['*', t('routing.allPorts')], ...(midiDevs.inputs || []).map((d) => [d.id, d.name || d.id])];
      const chOpts = [['all', t('routing.omni')], ...Array.from({ length: 16 }, (_, i) => [String(i + 1), `Ch ${i + 1}`])];
      for (const m of midiMods) {
        const cur = state.midiInputs[m.instanceId] || { portId: '*', portName: t('routing.allPorts'), channel: 'all' };
        const portSel = mkSel(portOpts, cur.portId, (val) => {
          const name = portOpts.find((x) => x[0] === val)?.[1] || val;
          setInstanceMidiRoute('input', m.instanceId, { ...getAbdmRoutingState().midiInputs[m.instanceId], portId: val, portName: name, channel: cur.channel });
          audioCtrl?.syncRack?.();
        });
        const chSel = mkSel(chOpts, cur.channel, (val) => {
          setInstanceMidiRoute('input', m.instanceId, { ...getAbdmRoutingState().midiInputs[m.instanceId], channel: val === 'all' ? 'all' : Number(val) });
          audioCtrl?.syncRack?.();
        });
        wrap.appendChild(mkRow(`${m.instanceId} (midi_cv)`, [portSel, chSel]));
      }
    }

    const midiOutMods = modules.filter((m) => m.moduleId === 'midi_out');
    addSection(t('routing.outputsSection'));
    if (!midiOutMods.length) {
      wrap.appendChild(mkRow(t('routing.noneOut'), []));
    } else {
      const portOpts = [['*', t('routing.allPorts')], ...(midiDevs.outputs || []).map((d) => [d.id, d.name || d.id])];
      const chOpts = [['0', t('routing.byModule')], ...Array.from({ length: 16 }, (_, i) => [String(i + 1), `Ch ${i + 1}`])];
      const firstOut = midiDevs.outputs?.[0];
      for (const m of midiOutMods) {
        const cur = state.midiOutputs[m.instanceId] || (firstOut
          ? { portId: firstOut.id, portName: firstOut.name || firstOut.id, channel: 0 }
          : { portId: '*', portName: t('routing.allPorts'), channel: 0 });
        const live = () => getAbdmRoutingState().midiOutputs[m.instanceId] || cur;
        const portSel = mkSel(portOpts, cur.portId, (val) => {
          const name = portOpts.find((x) => x[0] === val)?.[1] || val;
          setInstanceMidiRoute('output', m.instanceId, { ...live(), portId: val, portName: name });
          audioCtrl?.syncRack?.();
        });
        const chSel = mkSel(chOpts, cur.channel === 'all' ? 0 : cur.channel, (val) => {
          setInstanceMidiRoute('output', m.instanceId, { ...live(), channel: Number(val) || 0 });
          audioCtrl?.syncRack?.();
        });
        wrap.appendChild(mkRow(`${m.instanceId} (midi_out)`, [portSel, chSel]));
      }
    }

    const audioMods = modules.filter((m) => m.moduleId === 'audio_in' || m.moduleId === 'audio_out');
    addSection(t('routing.busSection'));
    if (!audioMods.length) {
      wrap.appendChild(mkRow(t('routing.noneBus'), []));
    } else {
      const pairOpts = AUDIO_PAIRS.map((p) => [p.pair.join(','), t(p.key)]);
      for (const m of audioMods) {
        const kind = m.moduleId === 'audio_in' ? 'input' : 'output';
        const bucket = kind === 'input' ? state.audioInputs : state.audioOutputs;
        const cur = bucket[m.instanceId]?.channelPair || [0, 1];
        const sel = mkSel(pairOpts, cur.join(','), (val) => {
          const pair = val.split(',').map(Number);
          setInstanceAudioPair(kind, m.instanceId, pair);
        });
        wrap.appendChild(mkRow(`${m.instanceId} (${m.moduleId})`, [sel]));
      }
    }

    addSection(t('routing.surfacesSection'));
    const targetOpts = [['all', t('routing.allBus')], ...midiMods.map((m) => [m.instanceId, m.instanceId])];
    const surfChOpts = Array.from({ length: 16 }, (_, i) => [String(i), `Ch ${i + 1}`]);
    for (const [sid, label] of [['keyboard', t('routing.keyboard')], ['pads', '16 Pads'], ['seq', t('routing.seqSurface')], ['arp', t('routing.arpSurface')]]) {
      const cur = state.surfaces[sid] || { target: 'all', channel: 0 };
      const tSel = mkSel(targetOpts, cur.target, (val) => setSurfaceRoute(sid, { ...getAbdmRoutingState().surfaces[sid], target: val }));
      const cSel = mkSel(surfChOpts, cur.channel, (val) => setSurfaceRoute(sid, { ...getAbdmRoutingState().surfaces[sid], channel: Number(val) }));
      wrap.appendChild(mkRow(label, [tSel, cSel]));
    }
  };

  unsubLocale = onLocaleChange(() => {
    shell.setTitle(t('routing.title'));
    shell.setBadge(t('routing.badge'));
    shell.closeBtn?.setAttribute('aria-label', t('common.close'));
    if (shell.isOpen()) render();
  });

  render();
  shell.setContent(wrap);
  shell.open();
}
