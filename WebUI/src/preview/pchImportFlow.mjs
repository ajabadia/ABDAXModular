/**
 * Puente del .pch de Nord Modular G1 con el pipeline de entrada de ficheros.
 * Convierte el texto, deja el patch listo para cargar y resume lo que va al rack.
 * Los fallos vuelven como lista de errores con el nombre del fichero para el Audit Drawer.
 * Los textos salen de t(): sin locale propio usa el activo (castellano por defecto).
 */
import { importPchToAbdmod } from '../io/pchImporter.mjs';
import { t } from '../i18n/abdmI18n.mjs';

const patchName = (fileName) => String(fileName ?? '').replace(/\.pch$/i, '').trim() || 'Nord Modular G1';

const clip = (items, max = 3) => {
  const head = items.slice(0, max).join(', ');
  return items.length > max ? `${head} (+${items.length - max})` : head;
};

const asPatch = (patch) => (typeof patch === 'string' ? JSON.parse(patch) : patch ?? {});

/** Texto del aviso: modulos y cables importados, mas lo que se quedo fuera. */
export function pchSummaryText(res) {
  const patch = asPatch(res.patch);
  const name = patch.metadata?.name || 'Nord Modular G1';
  // cableCount excluye los cables internos de las envolventes expandidas: el aviso cuenta los del .pch.
  const cables = res.cableCount ?? patch.cables?.length ?? 0;
  const omitted = res.unsupportedObjects ?? [];
  const warnings = res.warnings ?? [];
  let text = t('notice.pchSummary', { name, n: res.mappedCount, c: cables });
  if (omitted.length) {
    const types = clip(omitted.map((o) => o.type));
    text += t('notice.pchUnsupported', { n: omitted.length, types });
  }
  if (warnings.length) text += t('notice.pchWarnings', { n: warnings.length });
  return text;
}

/** Importa el .pch y devuelve { ok, patchText, summary } o { ok:false, errors }. */
export function importPchFile(text, fileName, catalogById) {
  let res;
  try {
    res = importPchToAbdmod(text, catalogById, { name: patchName(fileName) });
  } catch (err) {
    return { ok: false, errors: [err?.message || t('notice.pchUnreadable')] };
  }
  if (!res.mappedCount) {
    const skipped = res.unsupportedObjects?.length ?? 0;
    return { ok: false, errors: [t('notice.pchNoModules', { n: skipped })] };
  }
  return { ok: true, patchText: JSON.stringify(res.patch), summary: pchSummaryText(res) };
}
