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
