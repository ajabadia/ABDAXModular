import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { MIME_TYPES, parsePort, resolveSafePath } from './lib/devPreviewPaths.mjs';

const DEBUG_URLS = [
  '/@abdsynths/shared/i18n',
  '/src/preview/@abdsynths/midi-keyb/keyboard.css',
  '/src/preview/@abdsynths/shared/styles/tokens.css',
  '/@abdsynths/Utils/number.js',
  '/@abdsynths/shared/Utils/number.js',
  '/@abdsynths/Components/index.js',
  '/@abdsynths/Contracts/parameterSpecCatalog.js',
  '/@abdsynths/Contracts/abdeep_modulation_matrix.json',
  '/@abdsynths/shared/Contracts/abdeep_modulation_matrix.json',
  '/@abdsynths/shared/Contracts/index.js',
];

const debugReport = () => DEBUG_URLS.map((url) => {
  const target = resolveSafePath(url);
  const exists = target ? fs.existsSync(target) : false;
  return `${url} => ${JSON.stringify(target)} exists=${exists}`;
}).join(String.fromCharCode(10)) + String.fromCharCode(10);

const server = http.createServer((req, res) => {
  if (req.url === '/__dbg__/save-spec' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 512000) req.destroy(); });
    req.on('end', () => {
      try {
        const { id, content } = JSON.parse(body || '{}');
        if (!/^[a-z0-9_]+$/.test(String(id || ''))) throw new Error('invalid_id');
        const parsed = JSON.parse(String(content || ''));
        const outPath = path.resolve(process.cwd(), 'specs', 'modules', `${id}.module.json`);
        fs.writeFileSync(outPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, file: `specs/modules/${id}.module.json` }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
    });
    return;
  }

  if (req.url === '/__dbg__/save-working-dir-file' && req.method === 'POST') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; if (body.length > 2048000) req.destroy(); });
    req.on('end', () => {
      const reply = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
      };
      try {
        const { dir, path: relative, content } = JSON.parse(body || '{}');
        const base = path.resolve(String(dir || ''));
        const rel = String(relative || '');
        if (!dir || !rel || rel.includes('..')) throw new Error('invalid_path');
        const target = path.resolve(base, rel);
        if (!target.startsWith(base + path.sep)) throw new Error('unsafe_path');
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, String(content ?? ''), 'utf8');
        reply(200, { ok: true, file: path.relative(base, target).split(path.sep).join('/') });
      } catch (err) {
        reply(400, { ok: false, error: err.message });
      }
    });
    return;
  }

  if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (req.url === '/__dbg__/resolve') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(debugReport());
    return;
  }

  if (req.url.startsWith('/__dbg__/list-working-dir-files') || req.url.startsWith('/__dbg__/read-working-dir-file')) {
    const reply = (status, payload) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(payload));
    };
    try {
      const u = new URL(req.url, 'http://localhost');
      const baseDir = path.resolve(u.searchParams.get('dir') || '');
      if (!u.searchParams.get('dir') || !fs.existsSync(baseDir) || !fs.statSync(baseDir).isDirectory()) throw new Error('missing_dir');
      if (u.pathname === '/__dbg__/read-working-dir-file') {
        const rel = u.searchParams.get('path') || '';
        if (!rel || rel.includes('..')) throw new Error('invalid_path');
        const target = path.resolve(baseDir, rel);
        if (!target.startsWith(baseDir + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) throw new Error('missing_file');
        reply(200, { ok: true, file: rel, text: fs.readFileSync(target, 'utf8') });
      } else {
        const suffix = u.searchParams.get('suffix') || '';
        const files = fs.readdirSync(baseDir, { withFileTypes: true })
          .filter((e) => e.isFile() && e.name.endsWith(suffix))
          .map((e) => e.name)
          .sort((a, b) => a.localeCompare(b));
        reply(200, { ok: true, files });
      }
    } catch (err) {
      reply(400, { ok: false, error: err.message });
    }
    return;
  }

  if (req.url.startsWith('/__dbg__/working-dir-modules')) {
    try {
      const u = new URL(req.url, 'http://localhost');
      const baseDir = u.searchParams.get('dir') || '';
      const modsDir = baseDir ? path.join(baseDir, 'Modules') : '';
      const modules = [];
      if (modsDir && fs.existsSync(modsDir) && fs.statSync(modsDir).isDirectory()) {
        for (const entry of fs.readdirSync(modsDir, { withFileTypes: true })) {
          const pkgDir = entry.isDirectory() ? path.join(modsDir, entry.name) : modsDir;
          const jsonPath = entry.isDirectory()
            ? path.join(pkgDir, `${entry.name}.module.json`)
            : (entry.name.endsWith('.module.json') ? path.join(modsDir, entry.name) : '');
          if (!jsonPath || !fs.existsSync(jsonPath)) continue;
          const spec = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
          let thumbDataUrl = null;
          if (entry.isDirectory()) {
            const tp = ['thumb.webp', 'thumb.png'].map((f) => path.join(pkgDir, f)).find((p) => fs.existsSync(p));
            if (tp) thumbDataUrl = `data:image/${tp.endsWith('.webp') ? 'webp' : 'png'};base64,${fs.readFileSync(tp).toString('base64')}`;
          }
          const hp = entry.isDirectory() ? path.join(pkgDir, 'help.json') : '';
          const help = hp && fs.existsSync(hp) ? JSON.parse(fs.readFileSync(hp, 'utf8')) : null;
          modules.push({ spec, thumbDataUrl, help });
        }
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true, modules }));
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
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
