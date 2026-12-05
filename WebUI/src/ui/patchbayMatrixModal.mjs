import { createModalDialog } from '@abdsynths/shared/components';
import { attachPianoRollResize } from '../../../../ABDShared/Components/PianoRoll/pianoRollResize.js';
import { onLocaleChange, t } from '../i18n/abdmI18n.mjs';

const SIG_COLOR = { audio: 'var(--sig-audio)', cv: 'var(--sig-cv)', gate: 'var(--sig-gate)', trig: 'var(--sig-gate)', clock: 'var(--sig-clock, var(--sig-gate))' };

const collectPorts = () => {
  const outs = [], ins = [];
  for (const el of document.querySelectorAll('#rack-mount [data-jack-id]')) {
    const id = el.dataset.jackId;
    if (!id) continue;
    const mod = el.closest('[data-instance-id]');
    const modName = mod?.querySelector('.mod-header__name, .mod-header__title, .mod-title')?.textContent?.trim() || mod?.dataset.instanceId || '';
    const dir = el.dataset.jackDirection === 'out' ? 'out' : 'in';
    const sig = el.dataset.portType || 'audio';
    const port = id.split('.').slice(1).join('.') || id;
    const item = { id, modName, port, sig, label: `${modName} · ${port}` };
    (dir === 'out' ? outs : ins).push(item);
  }
  return { outs, ins };
};

export function mountAbdmPatchbayMatrix() {
  const btn = document.getElementById('abdm-matrix-btn');
  if (!btn || btn.dataset.matrixBound === '1') return null;
  btn.dataset.matrixBound = '1';

  let shell = null;
  let filterSig = 'all';
  let query = '';
  let unsubLocale = () => {};

  const renderGrid = () => {
    const mgr = document.getElementById('rack-mount')?.__abdmCableManager;
    if (!shell || !mgr) return;
    const { outs, ins } = collectPorts();
    const q = query.trim().toLowerCase();
    const fOuts = outs.filter((o) => (filterSig === 'all' || o.sig === filterSig) && (!q || o.label.toLowerCase().includes(q)));
    const fIns = ins.filter((i) => !q || i.label.toLowerCase().includes(q));

    const byKey = new Map();
    for (const c of mgr.cables.values()) byKey.set(`${c.fromId}->${c.toId}`, c);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;height:100%;';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;';
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = t('patchbay.filter');
    search.value = query;
    search.style.cssText = 'flex:1;min-width:160px;padding:4px 8px;border-radius:4px;border:1px solid var(--color-panel-border);background:var(--color-panel-bg);color:var(--color-text-main);font-size:11px;';
    search.addEventListener('input', () => { query = search.value; renderGrid(); });
    bar.appendChild(search);

    for (const sig of ['all', 'audio', 'cv', 'gate']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = sig.toUpperCase();
      b.className = `btn btn-xs btn-outline${filterSig === sig ? ' is-active' : ''}`;
      b.addEventListener('click', () => { filterSig = sig; renderGrid(); });
      bar.appendChild(b);
    }
    wrap.appendChild(bar);

    const scroller = document.createElement('div');
    scroller.style.cssText = 'overflow:auto;border:1px solid var(--color-panel-border);border-radius:4px;flex:1;';
    const table = document.createElement('table');
    table.style.cssText = 'border-collapse:collapse;font-size:10px;width:max-content;';

    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    const corner = document.createElement('th');
    corner.textContent = t('patchbay.corner', { n: mgr.cables.size });
    corner.style.cssText = 'position:sticky;left:0;top:0;z-index:3;background:var(--color-bg-base);padding:4px 8px;border:1px solid var(--color-panel-border-dim);text-align:left;';
    hr.appendChild(corner);

    for (const i of fIns) {
      const th = document.createElement('th');
      th.title = i.label;
      th.textContent = i.label;
      th.style.cssText = 'position:sticky;top:0;z-index:2;background:var(--color-panel-surface);padding:4px 3px;border:1px solid var(--color-panel-border-dim);writing-mode:vertical-rl;transform:rotate(180deg);max-height:110px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
      hr.appendChild(th);
    }
    thead.appendChild(hr);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (const o of fOuts) {
      const tr = document.createElement('tr');
      const rowHead = document.createElement('th');
      rowHead.textContent = o.label;
      rowHead.title = o.label;
      rowHead.style.cssText = 'position:sticky;left:0;z-index:1;background:var(--color-panel-surface);padding:3px 8px;border:1px solid var(--color-panel-border-dim);text-align:left;white-space:nowrap;';
      tr.appendChild(rowHead);

      for (const i of fIns) {
        const td = document.createElement('td');
        const cable = byKey.get(`${o.id}->${i.id}`);
        td.title = `${o.modName} (${o.id}) -> ${i.modName} (${i.id})`;
        td.style.cssText = 'width:20px;height:20px;text-align:center;border:1px solid var(--color-panel-border-dim);cursor:pointer;';
        if (cable) {
          const dot = document.createElement('span');
          dot.style.cssText = `display:inline-block;width:10px;height:10px;border-radius:50%;background:${cable.color || SIG_COLOR[o.sig] || 'var(--sig-audio)'};opacity:${cable.normalled ? '0.45' : '1'};`;
          td.appendChild(dot);
        }
        td.addEventListener('click', () => {
          if (cable) mgr.disconnectCable(cable.id);
          else mgr.createCable(o.id, i.id);
          renderGrid();
        });
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    scroller.appendChild(table);
    wrap.appendChild(scroller);
    shell.setContent(wrap);
  };

  btn.addEventListener('click', () => {
    if (shell) { shell.close(); return; }
    shell = createModalDialog({
      title: t('patchbay.title'),
      badge: t('patchbay.badge'),
      size: 'xl',
      mode: 'modeless',
      onClose: () => { unsubLocale(); shell = null; },
    });
    shell.dialog.style.cssText += ';display:flex;flex-direction:column;min-width:520px;min-height:380px;';
    const body = shell.dialog.querySelector('.abd-modal-body');
    if (body) body.style.cssText += ';display:flex;flex-direction:column;flex:1;min-height:0;';
    attachPianoRollResize(shell.dialog, null, 520, 380);
    unsubLocale = onLocaleChange(() => {
      if (!shell) return;
      shell.setTitle(t('patchbay.title'));
      shell.setBadge(t('patchbay.badge'));
      shell.closeBtn?.setAttribute('aria-label', t('common.close'));
      renderGrid();
    });
    renderGrid();
    shell.open();
    requestAnimationFrame(() => {
      if (!shell) return;
      const tbl = shell.dialog.querySelector('table');
      const natW = (tbl?.scrollWidth || 520) + 44;
      const natH = (tbl?.scrollHeight || 380) + 125;
      shell.dialog.style.width = `${Math.round(Math.max(520, Math.min((window.innerWidth || 1024) * 0.94, natW)))}px`;
      shell.dialog.style.height = `${Math.round(Math.max(380, Math.min((window.innerHeight || 768) * 0.9, natH)))}px`;
    });
  });

  return { refresh: renderGrid };
}
