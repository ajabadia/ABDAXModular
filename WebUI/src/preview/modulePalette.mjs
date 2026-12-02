const PROFILE_LABELS = {
  portable: 'Portable',
  visual_thru: 'Visual',
  desktop_only: 'Escritorio',
};

const FAMILY_CHIPS = [
  ['all', 'Todos'],
  ['osc', 'Osc'],
  ['filter', 'Filtros'],
  ['env', 'Env'],
  ['lfo', 'LFO'],
  ['vca', 'VCA'],
  ['utility', 'Mixer/Util'],
  ['io', 'I/O'],
  ['sequencer', 'Clock'],
  ['telemetry', 'Scope'],
];

export function filterModuleSpecs(specs, { query, family } = {}) {
  const q = String(query ?? '').trim().toLowerCase();
  return specs.filter((spec) => {
    if (family && family !== 'all' && spec.metadata.family !== family) return false;
    if (!q) return true;
    const haystack = [
      spec.id,
      spec.metadata.name,
      spec.metadata.description,
      ...(spec.metadata.tags ?? []),
    ]
      .map((s) => String(s ?? ''))
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function createCardButton(spec, onPick) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'mp-card portrait';
  card.dataset.moduleId = spec.id;

  const badge = document.createElement('span');
  badge.className = `mp-card__portrait-badge ${spec.export.profile}`;
  badge.textContent = PROFILE_LABELS[spec.export.profile] ?? 'Desconocido';

  const name = document.createElement('span');
  name.className = 'mp-card__name';
  name.textContent = spec.metadata.name;

  const hp = document.createElement('span');
  hp.className = 'mp-card__hp';
  hp.textContent = `${spec.metadata.rack.hp}HP`;

  const desc = document.createElement('span');
  desc.className = 'mp-card__desc';
  desc.textContent = spec.metadata.description ?? '';

  card.append(badge, name, hp, desc);
  card.addEventListener('click', () => onPick(spec));
  return card;
}

export function renderModulePaletteModal(specs, { onClose, onSelect } = {}) {
  const specList = Array.isArray(specs) ? specs : [];
  const dialog = document.createElement('dialog');
  dialog.className = 'mp-dialog';
  dialog.setAttribute('aria-label', 'Agregar modulo al rack');

  const panel = document.createElement('div');
  panel.className = 'mp-panel';

  const header = document.createElement('div');
  header.className = 'mp-header';
  const title = document.createElement('span');
  title.className = 'mp-title';
  title.textContent = 'Agregar modulo';

  let closed = false;
  const closeDialog = (notify = false) => {
    if (closed) return;
    closed = true;
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    dialog.remove();
    if (notify) onClose?.();
  };

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mp-close';
  closeBtn.setAttribute('aria-label', 'Cerrar');
  closeBtn.textContent = 'x';
  closeBtn.addEventListener('click', () => closeDialog(true));
  header.append(title, closeBtn);

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'mp-search';
  input.placeholder = 'Buscar por nombre, id o etiquetas';
  input.setAttribute('aria-label', 'Buscar modulos');

  const chips = document.createElement('div');
  chips.className = 'mp-chips';
  const grid = document.createElement('div');
  grid.className = 'mp-grid';

  let activeFamily = 'all';
  const chipBtns = FAMILY_CHIPS.map(([fam, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-chip';
    btn.dataset.family = fam;
    btn.textContent = label;
    btn.toggleAttribute('data-active', fam === activeFamily);
    btn.addEventListener('click', () => {
      activeFamily = fam;
      for (const b of chipBtns) b.toggleAttribute('data-active', b.dataset.family === fam);
      renderCards();
    });
    chips.append(btn);
    return btn;
  });

  function renderCards() {
    const results = filterModuleSpecs(specList, { query: input.value, family: activeFamily });
    grid.replaceChildren();
    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Sin resultados';
      grid.append(empty);
      return;
    }
    for (const spec of results) {
      grid.append(createCardButton(spec, (picked) => {
        closeDialog(false);
        onSelect?.(picked);
      }));
    }
  }

  input.addEventListener('input', renderCards);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) closeDialog(true);
  });
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    closeDialog(true);
  });

  panel.append(header, input, chips, grid);
  dialog.append(panel);
  renderCards();
  document.body.append(dialog);
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
  input.focus();
  return dialog;
}

export function openModulePalette(specs) {
  return renderModulePaletteModal(specs, {});
}
