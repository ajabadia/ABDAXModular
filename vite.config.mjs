import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webUiRoot = path.resolve(__dirname, 'WebUI');
const specsRoot = path.resolve(__dirname, 'specs');
const wasmSrcRoot = path.resolve(webUiRoot, 'src', 'wasm');
const sharedRoot = path.resolve(__dirname, '..', 'ABDShared');
const sharedAssetsDir = path.resolve(sharedRoot, 'Assets', 'assets');

const mimeFor = (filePath) => {
  if (filePath.endsWith('.wasm')) return 'application/wasm';
  if (filePath.endsWith('.js') || filePath.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (filePath.endsWith('.json') || filePath.endsWith('.abdmod')) return 'application/json; charset=utf-8';
  if (filePath.endsWith('.webp')) return 'image/webp';
  if (filePath.endsWith('.png')) return 'image/png';
  if (filePath.endsWith('.svg')) return 'image/svg+xml';
  if (filePath.endsWith('.ttf')) return 'font/ttf';
  return 'application/octet-stream';
};

const serveSafeFile = (baseDir, urlPath, res) => {
  const rel = decodeURIComponent(String(urlPath || '/').split('?')[0]).replace(/^\/+/, '');
  const candidate = path.resolve(baseDir, rel);
  if (!candidate.startsWith(baseDir) || !fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return false;
  }
  res.setHeader('Content-Type', mimeFor(candidate));
  fs.createReadStream(candidate).pipe(res);
  return true;
};

const copyFiltered = (srcDir, dstDir, filterFn) => {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(dstDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir)) {
    if (filterFn && !filterFn(name)) continue;
    const src = path.join(srcDir, name);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(dstDir, name));
  }
};

export default defineConfig({
  root: webUiRoot,
  base: './',
  plugins: [
    {
      name: 'abdaxmodular-assets',
      configureServer(server) {
        server.middlewares.use('/specs', (req, res, next) => (
          serveSafeFile(specsRoot, req.url, res) ? undefined : next()
        ));
        server.middlewares.use('/src/wasm', (req, res, next) => (
          serveSafeFile(wasmSrcRoot, req.url, res) ? undefined : next()
        ));
        server.middlewares.use('/assets/modules', (req, res, next) => (
          serveSafeFile(path.resolve(sharedRoot, 'Assets', 'modules'), req.url, res) ? undefined : next()
        ));
        server.middlewares.use('/assets', (req, res, next) => (
          serveSafeFile(sharedAssetsDir, req.url, res) ? undefined : next()
        ));
      },
      closeBundle() {
        const distRoot = path.resolve(webUiRoot, 'dist');
        copyFiltered(
          path.join(specsRoot, 'modules'),
          path.join(distRoot, 'specs', 'modules'),
          (n) => n.endsWith('.module.json'),
        );
        copyFiltered(
          path.join(specsRoot, 'fixtures'),
          path.join(distRoot, 'specs', 'fixtures'),
          (n) => n.endsWith('.abdmod') || n.endsWith('.abdmodbank'),
        );
        copyFiltered(
          path.join(specsRoot, 'schema'),
          path.join(distRoot, 'specs', 'schema'),
          (n) => n.endsWith('.json'),
        );
        copyFiltered(
          path.join(specsRoot, 'docs'),
          path.join(distRoot, 'specs', 'docs'),
          (n) => n.endsWith('.json'),
        );
        copyFiltered(wasmSrcRoot, path.join(distRoot, 'src', 'wasm'));
        copyFiltered(
          path.resolve(__dirname, '../ABDShared/Assets/modules'),
          path.join(distRoot, 'assets', 'modules'),
          (n) => n.endsWith('.webp'),
        );
      },
    },
  ],
  build: {
    outDir: path.resolve(webUiRoot, 'dist'),
    emptyOutDir: true,
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('monaco-editor') || id.includes('Audit') || id.includes('audit')) return 'web-audit-monaco';
        },
        entryFileNames: 'assets/[name].js',
        chunkFileNames: (info) => (info.name === 'web-audit-monaco' ? 'web-only/[name].js' : 'assets/[name].js'),
        assetFileNames: (info) => (/monaco|codicon|audit/i.test(info.name || '') ? 'web-only/[name][extname]' : 'assets/[name][extname]'),
      },
    },
  },
  server: {
    port: 5315,
    strictPort: true,
    fs: {
      allow: ['..', '../..', sharedRoot],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(webUiRoot, 'src'),
    },
  },
});
