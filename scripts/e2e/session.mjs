/**
 * Sesion compartida de los e2e: arranca Vite (o reutiliza ABDM_E2E_BASE_URL), lanza Chromium y deja
 * una page lista. Cada .e2e.mjs la abre en before/after con su propio puerto, porque node --test
 * ejecuta los ficheros en paralelo y --strictPort no admite dos servidores en el mismo puerto.
 * Puertos y variables: rack_drop ABDM_E2E_PORT_DROP=5399, app_flows ABDM_E2E_PORT_APP=5401,
 * import_flows ABDM_E2E_PORT_IMPORTS=5402, rack_editing ABDM_E2E_PORT_RACK_EDIT=5403,
 * rack_selection ABDM_E2E_PORT_SELECTION=5404, surfaces_and_export ABDM_E2E_PORT_SURFACES=5405.
 * ABDM_E2E_BASE_URL reutiliza un servidor ya arrancado,
 * asi que con esa variable los ficheros van de uno en uno (compartirian el mismo rack).
 */
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FIXTURES = path.join(ROOT, 'specs', 'fixtures');
export const NM_SAMPLES = path.join(ROOT, 'docs', 'temp', 'nm_samples');
export const MODULES_DIR = path.join(ROOT, 'specs', 'modules');
// Un puerto por fichero; cada uno se puede pisar con su ABDM_E2E_PORT_*.
export const PORTS = Object.freeze({ drop: 5399, app: 5401, imports: 5402, rackEdit: 5403, selection: 5404, surfaces: 5405 });

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForServer = async (baseUrl) => {
  for (let i = 0; i < 120; i += 1) {
    try { const res = await fetch(`${baseUrl}/`); if (res.ok) return; } catch { /* aun no escucha */ }
    await sleep(250);
  }
  throw new Error(`Vite no respondio en ${baseUrl}`);
};

export const startSession = async (port) => {
  const session = { baseUrl: process.env.ABDM_E2E_BASE_URL || `http://localhost:${port}`, server: null, browser: null, page: null };
  if (!process.env.ABDM_E2E_BASE_URL) {
    const bin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
    session.server = spawn(process.execPath, [bin, '--port', String(port), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
    await waitForServer(session.baseUrl);
  }
  session.browser = await chromium.launch();
  // Ancho de escritorio: por debajo de 1520 la navbar se compacta en un unico menu "≡".
  session.page = await session.browser.newPage({ viewport: { width: 1680, height: 900 } });
  await session.page.goto(`${session.baseUrl}/`, { waitUntil: 'load' });
  await session.page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 30000 });
  await session.page.waitForSelector('.module-chassis');
  return session;
};

export const stopSession = async (session) => {
  await session?.browser?.close();
  session?.server?.kill();
};

/** Helpers de pagina que comparten los flujos. */
export const createHelpers = (page) => {
  const countModules = () => page.locator('.module-chassis').count();
  const instanceIds = () => page.$$eval('.module-chassis', (els) => els.map((el) => el.dataset.instanceId));
  const waitForModuleCount = (expected, timeout = 15000) =>
    page.waitForFunction((n) => document.querySelectorAll('.module-chassis').length === n, expected, { timeout });
  const waitForModuleCountChange = (previous, timeout = 20000) =>
    page.waitForFunction((n) => document.querySelectorAll('.module-chassis').length !== n, previous, { timeout });

  // Drop real: DataTransfer + File en el navegador, con Alt opcional para el modo append.
  const dropFile = async (name, text, { altKey = false } = {}) => {
    const dataTransfer = await page.evaluateHandle((args) => {
      const dt = new DataTransfer();
      dt.items.add(new File([args.text], args.name, { type: 'text/plain' }));
      return dt;
    }, { name, text });
    await page.dispatchEvent('#rack-mount', 'dragover', { dataTransfer, altKey });
    const mode = await page.getAttribute('#rack-mount', 'data-drop-mode');
    const highlighted = await page.getAttribute('#rack-mount', 'data-drop-active');
    await page.dispatchEvent('#rack-mount', 'drop', { dataTransfer, altKey });
    await dataTransfer.dispose();
    return { mode, highlighted };
  };

  // Los menus de la navbar se abren por clic en el trigger y se pintan en un dropdown aparte.
  const openMenu = async (label) => {
    await page.keyboard.press('Escape');
    await page.locator('.nav-menu-trigger', { hasText: label }).first().click();
    await page.locator('.sync-nav-dropdown, .nav-dropdown, [class*="nav-dropdown"]').first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {});
  };
  const clickMenuAction = async (action, value) => {
    const sel = value === undefined ? `button.nav-item[data-action="${action}"]` : `button.nav-item[data-action="${action}"][data-value="${value}"]`;
    const btn = page.locator(sel).first();
    if (!(await btn.isVisible().catch(() => false))) await page.locator('.nav-has-sub:visible', { has: btn }).first().hover().catch(() => {});
    await btn.click();
  };
  const openSubmenu = async (label) => { await page.locator('.nav-has-sub:visible', { hasText: label }).first().hover(); };

  return { countModules, instanceIds, waitForModuleCount, waitForModuleCountChange, dropFile, openMenu, clickMenuAction, openSubmenu };
};
