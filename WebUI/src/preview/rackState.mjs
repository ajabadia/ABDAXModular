export const MODULE_IDS = [
  'midi_cv', 'vco', 'vcf', 'vca', 'adsr', 'lfo',
  'mixer', 'vu_scope', 'audio_out', 'audio_in', 'clock_sync',
];

export const DEMO_EXTRAS = ['lfo', 'vco', 'vcf'].map((mid, i) => ({
  instanceId: `demo_${mid}_${i}`,
  moduleId: mid,
  skin: ['doepfer', 'industrial', 'moog'][i],
  lockCustomSkin: i === 2,
  params: {},
}));

export const el = (tag, cls, attrs = {}) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
};

export const fetchJson = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
  return res.json();
};

export const cloneState = (modules, cables) => ({
  rack: { modules: modules.map((m) => ({ ...m, params: { ...(m.params ?? {}) } })) },
  cables: cables.map((c) => ({
    from: { ...c.from },
    to: { ...c.to },
    color: c.color ?? null,
    normalled: Boolean(c.normalled),
  })),
});

export const nextInstanceId = (modules, base) => {
  const used = new Set(modules.map((m) => m.instanceId));
  let n = 1;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
};

export const normalizeModules = (rawList, specsById) => rawList.map((inst) => ({
  instanceId: inst.instanceId,
  moduleId: inst.moduleId,
  skin: inst.skin ?? 'inherit',
  lockCustomSkin: Boolean(inst.lockCustomSkin),
  params: { ...(inst.params ?? {}) },
  hp: specsById.get(inst.moduleId)?.metadata.rack.hp ?? 8,
  pinned: Boolean(inst.pinned),
}));

export const downloadTextFile = (filename, content, mimeType = 'text/plain;charset=utf-8') => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const bindPatchFileEvents = (stageEl, fileInput, onText) => {
  fileInput?.addEventListener('change', async () => {
    const f = fileInput.files?.[0];
    fileInput.value = '';
    if (f) onText(await f.text());
  });
  stageEl?.addEventListener('dragover', (e) => e.preventDefault());
  stageEl?.addEventListener('drop', async (e) => {
    e.preventDefault();
    const f = e.dataTransfer?.files?.[0];
    if (f) onText(await f.text());
  });
};
