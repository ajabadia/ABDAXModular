/**
 * Importacion de .pch desde el menu de la navbar.
 * Vive aparte de abdmNavbar.mjs para que ese fichero siga por debajo de 200 lineas.
 */
import { t } from '../i18n/abdmI18n.mjs';
import { openAxpImportConfirmModal } from './axpImportModal.mjs';

export function runPchNavbarImport({ getRackState, onNotice } = {}) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.pch';
  inp.onchange = async () => {
    const f = inp.files?.[0];
    if (!f) return;
    openAxpImportConfirmModal({
      pchText: await f.text(),
      fileName: f.name,
      specsById: getRackState?.()?.specsById,
      onNotice,
      onConfirm: (res) => {
        document.getElementById('rack-mount')?.__abdmLoadPatch?.(JSON.stringify(res.patch));
        const skipped = res.unsupportedObjects?.length ?? 0;
        const tail = skipped ? t('notice.pchSkipped', { n: skipped }) : '';
        onNotice?.(`${t('notice.pchImported', { n: res.mappedCount })}${tail}`, skipped ? 'warning' : 'success');
      },
    });
  };
  inp.click();
}
