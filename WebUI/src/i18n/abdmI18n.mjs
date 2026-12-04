import { createSynthI18n, DEFAULT_STORAGE_KEY } from '@abdsynths/shared/i18n';
import { en } from './locales/en.mjs';
import { es } from './locales/es.mjs';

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
