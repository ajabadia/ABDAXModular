import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const preview = path.join(root, 'WebUI', 'src', 'preview');
const uiDir = path.join(root, 'WebUI', 'src', 'ui');
const webui = path.join(root, 'WebUI');

const mjs = [
  'modulePalette.mjs',
  'moduleReorder.mjs',
  'app.mjs',
  'historyManager.mjs',
  'autoFaceplate.mjs',
  'uiFaceplate.mjs',
  'uiWidgets.mjs',
  'workingDirModules.mjs',
  'rackDropHandler.mjs',
  'rackReflow.mjs',
  'wasmSync.mjs',
  'wasmSyncTables.mjs',
  'syncWarnings.mjs',
  'audioController.mjs',
  'rackState.mjs',
  'fileDropPipeline.mjs',
  'pchImportFlow.mjs',
];
const uiMjs = [
  'abdmMenus.mjs',
  'abdmNavbar.mjs',
  'abdmSettingsModal.mjs',
  'keyboardDock.mjs',
  'macroContextMenu.mjs',
  'rackKnobTooltip.mjs',
  'abdmInfoModals.mjs',
  'noticeService.mjs',
  'bankModalList.mjs',
];
const extraMjs = [
  path.join(webui, 'src', 'i18n', 'abdmI18n.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'en.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'es.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'modulesEs.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'modulesEn.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'labelsEs.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'labelsEn.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'noticesEs.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'noticesEn.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'menusEs.mjs'),
  path.join(webui, 'src', 'i18n', 'locales', 'menusEn.mjs'),
  path.join(webui, 'src', 'audit', 'loadErrorsPanel.mjs'),
  path.join(webui, 'src', 'io', 'emitAxpTables.mjs'),
  path.join(webui, 'src', 'audit', 'auditSnapshot.mjs'),
  path.join(webui, 'src', 'audit', 'monacoAuditDrawer.mjs'),
];
const css = [
  'preview.css',
  'settings.css',
];

const EMOJI = /[\u{1F000}-\u{1FAFF}]/u;
const COLOR = /#[0-9a-fA-F]{3,8}\b|\brgba\(|\bhsla\(/u;

let fail = false;
const log = (msg) => console.log(msg);

for (const n of mjs) {
  const p = path.join(preview, n);
  log('--check ' + n);
  try {
    execSync('node --check ' + p, { encoding: 'utf8', stdio: 'pipe' });
    log('ok');
  } catch (err) {
    fail = true;
    console.error('FALLO ' + n + ': ' + (err.stdout || err.stderr || err.message));
  }
}

const checkNonCss = (p) => {
  const buf = fs.readFileSync(p);
  const text = buf.toString('utf8');
  if (buf[0] === 0xef) { fail = true; console.error('BOM ' + p); }
  if (text.includes('\r')) { fail = true; console.error('CRLF ' + p); }
  if (EMOJI.test(text)) { fail = true; console.error('emoji ' + p); }
  const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  if (lines >= 200 && (p.endsWith('.mjs') || p.endsWith('.css') || p.endsWith('.html'))) { fail = true; console.error('lineas ' + lines + ' ' + p); }
  if (p.endsWith('.mjs') && COLOR.test(text)) { fail = true; console.error('color ' + p); }
  log('calidad ' + path.relative(root, p) + ': ' + lines + ' lineas');
};

for (const n of mjs) checkNonCss(path.join(preview, n));
for (const n of uiMjs) {
  const full = path.join(uiDir, n);
  execSync('node --check ' + full, { encoding: 'utf8', stdio: 'pipe' });
  checkNonCss(full);
}
for (const full of extraMjs) {
  execSync('node --check ' + full, { encoding: 'utf8', stdio: 'pipe' });
  checkNonCss(full);
}
for (const n of css) checkNonCss(path.join(preview, n));
checkNonCss(path.join(webui, 'src', 'audit', 'auditDrawer.css'));

const indexHtml = path.join(webui, 'index.html');
if (fs.existsSync(indexHtml)) {
  checkNonCss(indexHtml);
} else {
  log('index.html: ausente (no se audita)');
}

log('--check: ' + (fail ? 'FALLO' : 'ok'));
process.exit(fail ? 1 : 0);
