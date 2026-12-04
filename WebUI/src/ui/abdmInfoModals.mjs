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
        name: shell.body.querySelector('#abdm-note-name')?.value?.trim() || 'Untitled Patch',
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
