/** Carga afinaciones Scala (.scl + .kbm opcional) y genera tablas V/Oct de 128 notas. */
import { parseScl, parseKbm, buildScalaTuningTable } from '../io/scalaParser.mjs';

const extOf = (name) => String(name ?? '').trim().toLowerCase().split('.').pop();
const stemOf = (name) => String(name ?? '').replace(/\.[^.]+$/, '').trim();
const fileList = (files) => Array.from(files ?? []);

/** Convierte una seleccion .scl (+.kbm opcional) en { tuningName, tuningTable }. */
export async function scalaTuningFromFiles(files) {
  const list = fileList(files);
  const sclFile = list.find((f) => extOf(f?.name) === 'scl');
  const kbmFile = list.find((f) => extOf(f?.name) === 'kbm');
  if (!sclFile) throw new Error('selecciona un archivo .scl (.kbm opcional)');
  const scl = parseScl(await sclFile.text());
  const kbm = kbmFile ? parseKbm(await kbmFile.text()) : null;
  const table = buildScalaTuningTable(scl, kbm);
  return {
    tuningName: scl.description || stemOf(sclFile.name) || 'Scala',
    tuningTable: Array.from(table),
  };
}

/** Abre un picker multiple .scl/.kbm y aplica la afinacion; errores van a onError. */
export function loadScalaTuning({ onApply, onError } = {}) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.scl,.kbm';
  inp.multiple = true;
  inp.style.display = 'none';
  inp.addEventListener('change', async () => {
    try { await onApply?.(await scalaTuningFromFiles(inp.files)); }
    catch (err) { onError?.(err); }
    finally { inp.remove(); }
  });
  inp.addEventListener('cancel', () => inp.remove());
  document.body.append(inp);
  inp.click();
  return inp; // util para test/DOM headless; el flujo lo retira al elegir/cancelar
}
