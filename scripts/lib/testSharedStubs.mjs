import { registerHooks } from 'node:module';

const COMPONENTS = `
export const createModalDialog = () => ({
  body: { append() {} },
  setContent() {},
  open() {},
  close() {},
  destroy() {},
});
`;

const I18N = `
const i18n = {
  initI18n() {},
  t: (key) => key,
  getLocale: () => 'es',
  getDictionary: () => ({}),
  setLocale() {},
  onLocaleChange: () => () => {},
  applyI18n() {},
};
export const DEFAULT_STORAGE_KEY = 'abdsynths.locale';
export const createSynthI18n = () => i18n;
`;

const STUBS = new Map([
  ['@abdsynths/shared/components', COMPONENTS],
  ['@abdsynths/shared/i18n', I18N],
]);
let installed = false;

export function installSharedStubs() {
  if (installed) return;
  installed = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      const source = STUBS.get(specifier);
      if (source) return { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true };
      return nextResolve(specifier, context);
    },
  });
}
