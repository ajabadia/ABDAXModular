import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const WEBUI_DIR = path.join(ROOT, 'WebUI');
const SPECS_DIR = path.join(ROOT, 'specs');
const FONTS_DIR = path.join(WEBUI_DIR, 'public', 'fonts');
const ASSETS_DIR = path.join(WEBUI_DIR, 'public', 'assets');
const SHARED_VENDOR_DIR = path.join(path.resolve(ROOT, '..'), 'ABDNeuModMakr/vendor/@abdsynths/shared');
const MIDI_KEYB_VENDOR_DIR = path.join(path.resolve(ROOT, '..'), 'ABDNeuModMakr/vendor/@abdsynths/midi-keyb');

export const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.abdmod': 'application/json; charset=utf-8',
    '.ttf': 'font/ttf',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.wasm': 'application/wasm',
    '.ts': 'application/javascript; charset=utf-8',
};

export const parsePort = (argv) => {
    const idx = argv.indexOf('--port');
    if (idx !== -1 && argv[idx + 1]) {
        const parsed = Number.parseInt(argv[idx + 1], 10);
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
    }
    return 5315;
};

const mapShared = (sub) => {
    if (sub === 'i18n') return 'Components/I18n/index.js';
    if (sub === 'components') return 'Components/index.js';
    if (sub.startsWith('components/')) return 'Components/' + sub.slice('components/'.length);
    if (sub.startsWith('styles/')) return 'Assets/styles/' + sub.slice('styles/'.length);
    if (sub.startsWith('themes/')) return 'Assets/styles/themes/' + sub.slice('themes/'.length);
    if (sub.startsWith('locales/')) return 'Components/I18n/locales/' + sub.slice('locales/'.length);
    if (sub.startsWith('Utils/') || sub.startsWith('Contracts/') || sub.startsWith('Components/')) return sub;
    return 'Components/' + sub;
};

const mapPreviewShared = (sub) => {
    if (sub === 'i18n') return 'Components/I18n/index.js';
    if (sub === 'components') return 'Components/index.js';
    if (sub.startsWith('components/')) return 'Components/' + sub.slice('components/'.length);
    if (sub.startsWith('styles/')) return 'Assets/styles/' + sub.slice('styles/'.length);
    if (sub.startsWith('themes/')) return 'Assets/styles/themes/' + sub.slice('themes/'.length);
    if (sub.startsWith('locales/')) return 'Components/I18n/locales/' + sub.slice('locales/'.length);
    if (sub.startsWith('Utils/') || sub.startsWith('Contracts/') || sub.startsWith('Components/') || sub.startsWith('Assets/')) return sub;
    return 'Components/' + sub;
};

export const resolveSafePath = (urlPath) => {
    let clean = decodeURIComponent(urlPath.split('?')[0]);
    let baseDir = WEBUI_DIR;
    if (clean.startsWith('/specs/')) {
        baseDir = SPECS_DIR;
        clean = clean.slice('/specs/'.length);
    } else if (clean.startsWith('/fonts/')) {
        baseDir = FONTS_DIR;
        clean = clean.slice('/fonts/'.length);
    } else if (clean.startsWith('/assets/')) {
        baseDir = ASSETS_DIR;
        clean = clean.slice('/assets/'.length);
    } else if (clean.startsWith('/@abdsynths/shared/')) {
        baseDir = SHARED_VENDOR_DIR;
        clean = mapShared(clean.slice('/@abdsynths/shared/'.length));
    } else if (clean.startsWith('/src/preview/@abdsynths/')) {
        const remainder = clean.slice('/src/preview/@abdsynths/'.length);
        baseDir = SHARED_VENDOR_DIR;
        if (remainder.startsWith('shared/')) {
            clean = mapPreviewShared(remainder.slice('shared/'.length));
        } else if (remainder.startsWith('midi-keyb/')) {
            const sub = remainder.slice('midi-keyb/'.length);
            if (sub.startsWith('@abdsynths/shared/')) {
                clean = mapPreviewShared(sub.slice('@abdsynths/shared/'.length));
            } else {
                baseDir = MIDI_KEYB_VENDOR_DIR;
                clean = sub === 'keyboard.css' ? 'src/keyboard.css' : 'src/' + sub;
            }
        } else {
            clean = remainder;
        }
    } else if (clean.startsWith('/@abdsynths/Contracts/')) {
        baseDir = SHARED_VENDOR_DIR;
        clean = clean.slice('/@abdsynths/Contracts/'.length);
        if (!clean.includes('/') && /\.(js|json)$/.test(clean)) clean = 'Contracts/' + clean;
    } else if (clean.startsWith('/@abdsynths/Components/')) {
        baseDir = SHARED_VENDOR_DIR;
        clean = clean.slice('/@abdsynths/Components/'.length);
        if (clean === 'index.js' || clean === '') clean = 'Components/index.js';
    } else if (clean.startsWith('/@abdsynths/Utils/')) {
        baseDir = SHARED_VENDOR_DIR;
        clean = 'Utils/' + clean.slice('/@abdsynths/Utils/'.length);
    } else if (clean.startsWith('/@abdsynths/midi-keyb/')) {
        let sub = clean.slice('/@abdsynths/midi-keyb/'.length);
        if (sub.startsWith('src/')) sub = sub.slice('src/'.length);
        baseDir = MIDI_KEYB_VENDOR_DIR;
        clean = 'src/' + sub;
    } else if (clean === '/fresh/' || clean === '/fresh') {
        clean = 'index.html';
        baseDir = WEBUI_DIR;
    } else {
        clean = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
    }

    if (clean.includes('..') || path.isAbsolute(clean)) return null;
    const candidate = path.resolve(baseDir, clean);
    const prefix = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
    if (candidate !== baseDir && !candidate.startsWith(prefix)) return null;
    return candidate;
};
