import { t } from '../i18n/abdmI18n.mjs';
import { renderPatchToWav } from '../io/offlineBounce.mjs';
import { downloadTextFile } from '../preview/rackState.mjs';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function openBounceModal({ defaultName = 'patch', onRender } = {}) {
  if (typeof document === 'undefined') return;
  const dialog = document.createElement('dialog');
  dialog.className = 'abdm-modal abdm-bounce-modal';
  dialog.innerHTML = `
    <div class="abdm-modal-head">
      <div><div class="abdm-badge">WAV</div><h2>${esc(t('bounce.title'))}</h2></div>
      <button type="button" class="abdm-x" data-x aria-label="${esc(t('common.close'))}">x</button>
    </div>
    <div class="abdm-modal-body">
      <label class="abdm-field"><span>${esc(t('bounce.duration'))}</span>
        <input id="bounce-sec" type="number" min="1" max="60" step="0.5" value="4" />
      </label>
      <label class="abdm-field"><span>${esc(t('bounce.bitDepth'))}</span>
        <select id="bounce-bits">
          <option value="16">${esc(t('bounce.bit16'))}</option>
          <option value="32">${esc(t('bounce.bit32'))}</option>
        </select>
      </label>
      <label class="abdm-field abdm-field-inline">
        <input id="bounce-note" type="checkbox" checked />
        <span>${esc(t('bounce.testNote'))}</span>
      </label>
      <p class="abdm-muted">${esc(t('bounce.testNoteHint'))}</p>
      <p id="bounce-status" class="abdm-muted" aria-live="polite"></p>
    </div>
    <div class="abdm-modal-foot">
      <button type="button" class="abdm-btn-secondary" data-cancel>${esc(t('bounce.cancel'))}</button>
      <button type="button" class="abdm-btn-primary" data-render>${esc(t('bounce.render'))}</button>
    </div>`;
  document.body.appendChild(dialog);
  const secEl = dialog.querySelector('#bounce-sec');
  const bitsEl = dialog.querySelector('#bounce-bits');
  const noteEl = dialog.querySelector('#bounce-note');
  const statusEl = dialog.querySelector('#bounce-status');
  const renderBtn = dialog.querySelector('[data-render]');
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector('[data-x]').addEventListener('click', close);
  dialog.querySelector('[data-cancel]').addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  renderBtn.addEventListener('click', async () => {
    const durationSec = Math.min(60, Math.max(1, Number(secEl.value) || 4));
    const bitDepth = Number(bitsEl.value) === 32 ? 32 : 16;
    const testNote = !!noteEl.checked;
    renderBtn.disabled = true; statusEl.textContent = t('bounce.rendering');
    try {
      await onRender?.({ durationSec, bitDepth, testNote, baseName: defaultName });
      close();
    } catch (err) {
      statusEl.textContent = t('bounce.fail', { reason: err?.message || String(err) });
      renderBtn.disabled = false;
    }
  });
  dialog.showModal();
}


export function runBounceExport({ buildCurrentPatch, specsById, notify }) {
  const patch = buildCurrentPatch?.() || {};
  const base = (patch?.meta?.name || 'patch').replace(/[^a-zA-Z0-9._-]+/g, '_') || 'patch';
  openBounceModal({
    defaultName: base,
    onRender: async ({ durationSec, bitDepth, testNote }) => {
      const cur = buildCurrentPatch?.() || patch;
      const hasMidi = (cur?.rack?.modules ?? []).some((m) => m?.moduleId === 'midi_cv');
      const midiEvents = (testNote && hasMidi) ? [{ frame: 0, type: 'noteOn', note: 48, velocity: 0.9 }, { frame: Math.floor(durationSec * 48000 * 0.8), type: 'noteOff', note: 48 }] : [];
      notify?.(t('bounce.rendering'), 'info');
      const res = await renderPatchToWav({ patch: cur, catalog: specsById, durationSec, sampleRate: 48000, bitDepth, midiEvents });
      downloadTextFile(`${base}.wav`, res.wavBuffer, 'audio/wav');
      const peak = Number.isFinite(res.peakDb) ? res.peakDb.toFixed(1) : '-inf';
      notify?.(t('bounce.done', { file: `${base}.wav`, sec: durationSec, peak }), 'success');
    },
  });
}
