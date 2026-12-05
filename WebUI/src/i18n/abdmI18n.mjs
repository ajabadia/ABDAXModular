import { createSynthI18n, DEFAULT_STORAGE_KEY } from '@abdsynths/shared/i18n';
import { en } from './locales/en.mjs';
import { es } from './locales/es.mjs';
import { LABELS as LABELS_EN } from './locales/labelsEn.mjs';
import { LABELS as LABELS_ES } from './locales/labelsEs.mjs';

export const abdmI18n = createSynthI18n({
  locales: { en, es },
  defaultLocale: 'es',
  detectBrowserLocale: false,
  storageKey: DEFAULT_STORAGE_KEY,
});

abdmI18n.initI18n();

export const t = (path, params) => abdmI18n.t(path, params);
export const getLocale = () => abdmI18n.getLocale();
export const getDictionary = () => abdmI18n.getDictionary();
export const setLocale = (locale) => abdmI18n.setLocale(locale);
export const onLocaleChange = (cb) => abdmI18n.onLocaleChange(cb);
export const applyI18n = (root) => abdmI18n.applyI18n(root);

// Etiquetas descriptivas de parametros, puertos y valores: traduccion por
// diccionario y, si no hay entrada (siglas Eurorack o texto propio del spec),
// la etiqueta original del spec.
const labelKey = (label) => String(label ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const pick = (enDict, esDict) => (abdmI18n.getLocale() === 'en' ? enDict : esDict);

// Diccionario completo y, si no hay frase exacta, palabra a palabra: asi los
// puertos compuestos ('CUTOFF CV', 'IN L', 'OUT R') traducen solo lo descriptivo.
const lookup = (dict, raw) => {
  const key = labelKey(raw);
  if (!key) return raw;
  if (dict[key] !== undefined) return dict[key];
  if (!key.includes(' ')) return raw;
  let changed = false;
  const words = raw.trim().split(/\s+/).map((word) => {
    const wKey = labelKey(word);
    const hit = dict[wKey];
    if (hit === undefined || hit.toLowerCase() === wKey) return word;
    changed = true;
    return hit;
  });
  return changed ? words.join(' ') : raw;
};

const localize = (dict, label) => {
  const raw = String(label ?? '');
  if (!labelKey(raw)) return raw;
  const hit = lookup(dict, raw);
  // En EN la entrada solo confirma la etiqueta: se conserva la caja del spec.
  return hit.toLowerCase() === labelKey(raw) ? raw : hit;
};

export const paramLabel = (label) => localize(pick(LABELS_EN, LABELS_ES), label);
export const portLabel = paramLabel;
// Valores de parametro (choices) de displays y tooltips: mismo diccionario.
export const choiceLabel = paramLabel;
