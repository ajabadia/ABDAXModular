import { createModalDialog } from '@abdsynths/shared/components';
import { t } from '../i18n/abdmI18n.mjs';
import { customModuleThumbs, refreshWorkingDirModules } from './workingDirModules.mjs';

const MUSICAL_FAMILIES = new Set(['osc', 'filter', 'env', 'lfo', 'vca', 'fx', 'sequencer']);
const TAG_CHIPS = ['poly', 'mutable', 'aira', 'percussion', 'granular', 'delay', 'reverb'];

export function filterModuleSpecs(specs, { query, family, tag, group } = {}) {
  const q = String(query ?? '').trim().toLowerCase();
  return specs.filter((spec) => {
    if (group === 'musical' && !MUSICAL_FAMILIES.has(spec.metadata.family)) return false;
    if (group === 'plumbing' && MUSICAL_FAMILIES.has(spec.metadata.family)) return false;
    if (family && family !== 'all' && spec.metadata.family !== family) return false;
    if (tag && !(spec.metadata.tags ?? []).includes(tag)) return false;
    if (!q) return true;
    const haystack = [spec.id, spec.metadata.name, ...(spec.metadata.tags ?? [])]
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
  const profileKey = `palette.profiles.${spec.export.profile}`;
  const profileTxt = t(profileKey);
  badge.textContent = profileTxt === profileKey ? spec.export.profile : profileTxt;

  const name = document.createElement('span');
  name.className = 'mp-card__name';
  const nameKey = `moduleNames.${spec.id}`;
  const localizedName = t(nameKey);
  name.textContent = localizedName === nameKey ? spec.metadata.name : localizedName;

  const hp = document.createElement('span');
  hp.className = 'mp-card__hp';
  hp.textContent = t('modules.hpLabel', { hp: spec.metadata.rack.hp });

  const desc = document.createElement('span');
  desc.className = 'mp-card__desc';
  desc.textContent = spec.metadata.description ?? '';

  const thumb = document.createElement('img');
  thumb.className = 'mp-card__thumb';
  thumb.src = customModuleThumbs.get(spec.id) || `/assets/modules/${spec.id}.webp`;
  thumb.alt = '';
  thumb.loading = 'lazy';
  thumb.addEventListener('error', () => {
    const ph = document.createElement('div');
    ph.className = 'mp-card__thumb mp-card__thumb--empty';
    ph.textContent = '?';
    thumb.replaceWith(ph);
  });

  const topRow = document.createElement('div');
  topRow.className = 'mp-card__top';
  topRow.append(badge, hp);

  const info = document.createElement('div');
  info.className = 'mp-card__info';
  info.append(topRow, name, desc);
  card.append(thumb, info);
  card.addEventListener('click', () => onPick(spec));
  return card;
}

export function renderModulePaletteModal(specs, { onClose, onSelect, getSpecs } = {}) {
  let specList = Array.isArray(specs) ? specs : [];
  const shell = createModalDialog({
    title: t('palette.title'),
    width: 'min(920px, 92vw)',
    onClose,
  });

  const panel = document.createElement('div');
  panel.className = 'mp-panel';
  panel.setAttribute('aria-label', t('palette.dialogAria'));

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'mp-search';
  input.placeholder = t('palette.searchPlaceholder');
  input.setAttribute('aria-label', t('palette.searchAria'));

  const groupBar = document.createElement('div');
  groupBar.className = 'mp-chips';
  const chips = document.createElement('div');
  chips.className = 'mp-chips';
  const grid = document.createElement('div');
  grid.className = 'mp-grid';

  let activeGroup = 'all';
  const groupBtns = [['all', t('palette.groupAll')], ['musical', t('palette.groupMusical')], ['plumbing', t('palette.groupPlumbing')]].map(([gid, label]) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-chip';
    btn.textContent = label;
    btn.toggleAttribute('data-active', gid === activeGroup);
    btn.addEventListener('click', () => {
      activeGroup = gid;
      for (const b of groupBtns) b.toggleAttribute('data-active', b === btn);
      renderCards();
    });
    groupBar.append(btn);
    return btn;
  });

  const FAMILIES = ['all', 'osc', 'filter', 'env', 'lfo', 'vca', 'fx', 'utility', 'io', 'sequencer', 'telemetry'];
  let activeFamily = 'all';
  let activeTag = '';
  const chipBtns = FAMILIES.map((fam) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mp-chip';
    btn.dataset.family = fam;
    btn.textContent = t(`palette.families.${fam}`);
    btn.toggleAttribute('data-active', fam === activeFamily);
    btn.addEventListener('click', () => {
      activeFamily = fam;
      for (const b of chipBtns) b.toggleAttribute('data-active', b.dataset.family === activeFamily);
      renderCards();
    });
    chips.append(btn);
    return btn;
  });
  const tagBtns = TAG_CHIPS.map((tg) => {
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mp-chip mp-chip--tag'; btn.dataset.tag = tg; btn.textContent = `#${tg}`;
    btn.addEventListener('click', () => { activeTag = activeTag === tg ? '' : tg; for (const b of tagBtns) b.toggleAttribute('data-active', b.dataset.tag === activeTag); renderCards(); });
    chips.append(btn); return btn;
  });

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'mp-chip';
  refreshBtn.textContent = t('palette.refresh');
  refreshBtn.addEventListener('click', async () => {
    refreshBtn.disabled = true;
    await refreshWorkingDirModules();
    specList = typeof getSpecs === 'function' ? getSpecs() : specList;
    refreshBtn.disabled = false;
    renderCards();
  });
  groupBar.append(refreshBtn);

  function renderCards() {
    const results = filterModuleSpecs(specList, { query: input.value, family: activeFamily, tag: activeTag, group: activeGroup });
    grid.replaceChildren();
    if (results.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mp-empty';
      empty.textContent = t('palette.empty');
      grid.append(empty);
      return;
    }
    const addGroup = (title, items) => {
      if (!items.length) return;
      if (title) {
        const h = document.createElement('div');
        h.style.cssText = 'grid-column:1/-1;font-size:11px;font-weight:700;text-transform:uppercase;opacity:0.7;padding:6px 2px 2px;border-top:1px solid var(--color-panel-border-dim);';
        h.textContent = title;
        grid.append(h);
      }
      for (const spec of items) {
        grid.append(createCardButton(spec, (picked) => { shell.close(); onSelect?.(picked); }));
      }
    };
    if (activeGroup === 'all' && activeFamily === 'all' && !input.value.trim()) {
      addGroup('', results.filter((s) => MUSICAL_FAMILIES.has(s.metadata.family)));
      addGroup('Fontaneria y Utilidades CV', results.filter((s) => !MUSICAL_FAMILIES.has(s.metadata.family)));
    } else {
      addGroup('', results);
    }
  }

  input.addEventListener('input', renderCards);
  panel.append(input, groupBar, chips, grid);
  shell.body.append(panel);
  renderCards();
  shell.open();
  input.focus();
}

export function openModulePalette(specs) {
  return renderModulePaletteModal(specs, {});
}
