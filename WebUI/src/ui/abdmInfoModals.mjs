import { createModalDialog } from '@abdsynths/shared/components';
import { getDictionary, onLocaleChange, t } from '../i18n/abdmI18n.mjs';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function createPatchNotesModal({ getMeta, onApply, onNotice } = {}) {
  const shell = createModalDialog({
    id: 'abdm-patch-notes-dialog',
    badge: t('patchNotes.badge'),
    title: t('patchNotes.title'),
    size: 'md',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const render = () => {
    const m = getMeta?.() ?? {};
    shell.body.innerHTML = `
      <form class="abdm-notes-form" id="abdm-notes-form">
        <div class="abdm-notes-row">
          <label class="abdm-settings-field"><span class="abdm-settings-label">${esc(t('patchNotes.nameLabel'))}</span>
            <input type="text" class="abdm-settings-input" id="abdm-note-name" value="${esc(m.name)}" /></label>
          <label class="abdm-settings-field"><span class="abdm-settings-label">${esc(t('patchNotes.authorLabel'))}</span>
            <input type="text" class="abdm-settings-input" id="abdm-note-author" value="${esc(m.author)}" /></label>
          <label class="abdm-settings-field"><span class="abdm-settings-label">${esc(t('patchNotes.categoryLabel'))}</span>
            <input type="text" class="abdm-settings-input" id="abdm-note-cat" value="${esc(m.category)}" /></label>
        </div>
        <label class="abdm-settings-field"><span class="abdm-settings-label">${esc(t('patchNotes.notesLabel'))}</span>
          <textarea class="abdm-notes-textarea" id="abdm-note-body" rows="7" placeholder="${esc(t('patchNotes.notesPlaceholder'))}">${esc(m.notes)}</textarea>
        </label>
        <div class="abdm-notes-foot">
          <button type="button" class="abdm-settings-btn" id="abdm-note-cancel">${esc(t('common.cancel'))}</button>
          <button type="submit" class="abdm-settings-btn abdm-settings-btn--accent">${esc(t('common.apply'))}</button>
        </div>
      </form>`;

    shell.body.querySelector('#abdm-note-cancel')?.addEventListener('click', () => shell.close());
    shell.body.querySelector('#abdm-notes-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      onApply?.({
        name: shell.body.querySelector('#abdm-note-name')?.value?.trim() || t('patchNotes.untitled'),
        author: shell.body.querySelector('#abdm-note-author')?.value?.trim() || 'ABD',
        category: shell.body.querySelector('#abdm-note-cat')?.value?.trim() || 'Modular',
        notes: shell.body.querySelector('#abdm-note-body')?.value ?? '',
      });
      onNotice?.(t('patchNotes.updatedNotice'));
      shell.close();
    });
  };

  const unsubLocale = onLocaleChange(() => {
    shell.badgeEl.textContent = t('patchNotes.badge');
    shell.titleEl.textContent = t('patchNotes.title');
    if (shell.isOpen()) render();
  });

  const open = () => {
    shell.dialog.removeAttribute('data-theme');
    render();
    shell.open();
    shell.body.querySelector('#abdm-note-body')?.focus();
  };

  return { open, toggle: () => (shell.isOpen() ? shell.close() : open()), destroy: () => { unsubLocale(); shell.destroy?.(); } };
}

export function createNoticeLogModal({ getLog, onClear } = {}) {
  const shell = createModalDialog({
    id: 'abdm-notice-log-dialog',
    badge: t('noticeLog.badge'),
    title: t('noticeLog.title'),
    size: 'md',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const render = () => {
    const entries = getLog?.() ?? [];
    const ul = document.createElement('ul');
    ul.className = 'abdm-notice-log';
    ul.style.cssText = 'margin:0;padding:0;list-style:none;max-height:56vh;overflow:auto;display:flex;flex-direction:column;gap:4px;';
    for (const entry of entries.slice().reverse()) {
      const li = document.createElement('li');
      li.setAttribute('data-severity', entry.severity);
      li.style.cssText = 'display:grid;grid-template-columns:64px 62px 1fr;gap:6px;font-size:11px;padding:3px 6px;border-radius:4px;background:var(--color-panel-surface);';
      const time = document.createElement('span');
      time.textContent = new Date(entry.at).toLocaleTimeString();
      const sev = document.createElement('b');
      sev.textContent = entry.severity;
      const msg = document.createElement('span');
      msg.textContent = entry.message;
      li.append(time, sev, msg);
      ul.appendChild(li);
    }
    const foot = document.createElement('div');
    foot.className = 'abdm-notes-foot';
    if (entries.length) {
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'abdm-settings-btn';
      clear.textContent = t('noticeLog.clear');
      clear.addEventListener('click', () => { onClear?.(); render(); });
      foot.appendChild(clear);
    }
    shell.body.replaceChildren(...(entries.length ? [ul] : [Object.assign(document.createElement('p'), { className: 'abdm-notes-empty', textContent: t('noticeLog.empty') })]), foot);
  };

  const unsubLocale = onLocaleChange(() => {
    shell.setTitle(t('noticeLog.title'));
    shell.setBadge(t('noticeLog.badge'));
    if (shell.isOpen()) render();
  });

  return {
    open: () => { shell.dialog.removeAttribute('data-theme'); render(); shell.open(); },
    destroy: () => { unsubLocale(); shell.destroy?.(); },
  };
}

export function createShortcutsModal() {
  const shell = createModalDialog({
    id: 'abdm-shortcuts-dialog',
    badge: t('shortcuts.badge'),
    title: t('shortcuts.title'),
    size: 'md',
    mode: 'modal',
    closedby: 'any',
    closeLabel: t('common.close'),
  });

  const render = () => {
    const groups = getDictionary()?.shortcuts?.groups ?? [];
    shell.badgeEl.textContent = t('shortcuts.badge');
    shell.titleEl.textContent = t('shortcuts.title');
    shell.body.innerHTML = `<div class="abdm-shortcuts-list">${groups.map(([key, desc]) =>
      `<div class="abdm-shortcut-row"><kbd class="abdm-kbd-pill">${esc(key)}</kbd><span>${esc(desc)}</span></div>`
    ).join('')}</div>`;
  };

  const unsubLocale = onLocaleChange(() => { if (shell.isOpen()) render(); });
  return {
    open: () => { shell.dialog.removeAttribute('data-theme'); render(); shell.open(); },
    destroy: () => { unsubLocale(); shell.destroy?.(); },
  };
}
