import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEBUI_DIR = path.join(ROOT, 'WebUI');
const SPECS_DIR = path.join(ROOT, 'specs');
const FONTS_DIR = path.join(WEBUI_DIR, 'public', 'fonts');
const ASSETS_DIR = path.join(WEBUI_DIR, 'public', 'assets');

const MIME_TYPES = {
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
};

const parsePort = (argv) => {
    const idx = argv.indexOf('--port');
    if (idx !== -1 && argv[idx + 1]) {
        const parsed = Number.parseInt(argv[idx + 1], 10);
        if (Number.isInteger(parsed) && parsed > 0 && parsed < 65536) return parsed;
    }
    return 5315;
};

const resolveSafePath = (urlPath) => {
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
    } else {
        clean = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
    }

    // Proteccion contra path traversal: rechaza '..' y rutas absolutas
    if (clean.includes('..') || path.isAbsolute(clean)) return null;

    const candidate = path.resolve(baseDir, clean);
    const prefix = baseDir.endsWith(path.sep) ? baseDir : `${baseDir}${path.sep}`;
    if (candidate !== baseDir && !candidate.startsWith(prefix)) return null;
    return candidate;
};

const server = http.createServer((req, res) => {
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
    }

    const filePath = resolveSafePath(req.url);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') {
        res.end();
        return;
    }
    fs.createReadStream(filePath).pipe(res);
});

const port = parsePort(process.argv.slice(2));
server.listen(port, '127.0.0.1', () => {
    console.log(`ABDAXModular Preview Server -> http://localhost:${port}`);
});

const shutdown = () => server.close(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
