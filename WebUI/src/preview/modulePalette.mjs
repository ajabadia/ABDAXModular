// ABDAXModular - Paleta de modulos (agregar) y borrado de instancias.
// Filtrado puro + mini-modal ligero. Sin colores literales fuera de CSS.

const FAMILY_LABELS = new Map([
  ['all', 'Todos'],
]);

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

const PORTRAIT_CONTENT = (spec) => `
  <div class="mp-card portrait" data-module-id="${spec.id}">
    <span class="mp-card__portrait-badge ${spec.export.profile}">${PORTRAIT_BADGE_LABEL(spec.export.profile)}</span>
    <span class="mp-card__name">${spec.metadata.name}</span>
    <span class="mp-card__hp">${spec.metadata.rack.hp}HP</span>
    <span class="mp-card__desc">${spec.metadata.description}</span>
  </div>
`.trim();

const PORTRAIT_BADGE_LABEL = (profile) => {
  switch (profile) {
    case 'portable':
      return 'Portable';
    case 'visual_thru':
      return 'Visual';
    case 'desktop_only':
      return 'Escritorio';
    default:
      return 'Desconocido';
  }
};

export function renderModulePaletteModal(specs, { onClose, onSelect } = {}) {
  const specList = Array.isArray(specs) ? specs : [];
  const body = document.body;
  const modal = document.createElement('div');
  modal.className = 'mp-modal';
  modal.tabIndex = -1;

  const overlay = document.createElement('div');
  overlay.className = 'mp-overlay';
  overlay.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('div');
  panel.className = 'mp-panel';

  const header = document.createElement('div');
  header.className = 'mp-header';
  header.innerHTML = '<span class="mp-title">Añadir modulo</span>';

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'mp-close';
  close.setAttribute('aria-label', 'Cerrar');
  close.innerHTML = '×';
  close.addEventListener('click', () => onClose?.());
  header.append(close);

  const chips = document.createElement('div');
  chips.className = 'mp-chips';
  chips.append(
    chipFor('all', 'Todos'),
    chipFor('osc', 'Osc'),
    chipFor('filter', 'Filtros'),
    chipFor('env', 'Env'),
    chipFor('lfo', 'LFO'),
    chipFor('vca', 'VCA'),
    chipFor('utility', 'Mixer/Util'),
    chipFor('io', 'I/O'),
    chipFor('sequencer', 'Clock'),
    chipFor('telemetry', 'Scope'),
  );

  const grid = document.createElement('div');
  grid.className = 'mp-grid';

  panel.append(header, chips, grid);
  modal.append(overlay, panel);

  let activeFamily = 'all';
  let currentResults = [];

  function chipFor(family, label) {
    const c = document.createElement('button');
    c.type = 'button';
    c.className = 'mp-chip';
    c.dataset.family = family;
    c.textContent = label;
    c.addEventListener('click', () => {
      activeFamily = family;
      chips.dataset.active = family;
      renderCards();
    });
    return c;
  }

  function renderCards() {
    currentResults = filterModuleSpecs(specList, { query: input.value, family: activeFamily });
    grid.replaceChildren();
    if (currentResults.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = 'Sin resultados';
      grid.append(empty);
      return;
    }
    for (const spec of currentResults) {
      grid.insertAdjacentHTML('beforeend', PORTRAIT_CONTENT(spec));
    }
    for (const card of grid.querySelectorAll('.mp-card')) {
      card.addEventListener('click', () => {
        onSelect?.(specList.find((s) => s.id === card.dataset.moduleId));
      });
    }
  }

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'mp-search';
  input.setAttribute('placeholder', 'Buscar por nombre, id o etiquetas');
  input.setAttribute('aria-label', 'Buscar modulos');
  input.addEventListener('input', renderCards);

  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target === overlay) onClose?.();
  });
  document.addEventListener('keydown', (handler) => {
    if (handler.key === 'Escape') onClose?.();
  }, { once: true });

  panel.prepend(input);
  renderCards();
  body.append(modal);
  modal.focus();
  return modal;
}

export function openModulePalette(specs) {
  return renderModulePaletteModal(specs, {});
}
