// Valida specs/docs/modules_help.json contra los manifiestos de specs/modules.
// Uso: node --test scripts/modules_help.test.mjs
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';

const HELP_PATH = 'specs/docs/modules_help.json';
const MODULES_DIR = 'specs/modules';
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const LANGS = ['es', 'en'];
const FIELDS = ['summary', 'signalFlow', 'tips', 'ksolotiNote'];

const raw = readFileSync(HELP_PATH, 'utf-8');
const help = JSON.parse(raw);

const manifests = Object.fromEntries(
  readdirSync(MODULES_DIR)
    .filter((file) => file.endsWith('.module.json'))
    .map((file) => {
      const manifest = JSON.parse(readFileSync(join(MODULES_DIR, file), 'utf-8'));
      return [manifest.id, manifest];
    }),
);

const moduleIds = Object.keys(manifests).sort();

const isText = (value) => typeof value === 'string' && value.trim().length > 0;

function requireLangText(entry, field, lang, minLength, at) {
  const value = entry[field]?.[lang];
  assert.ok(isText(value), `${at}.${field}.${lang}: falta o esta vacio`);
  assert.ok(value.trim().length >= minLength, `${at}.${field}.${lang}: demasiado corto (${value.trim().length} < ${minLength})`);
  assert.ok(!/\b(?:TODO|FIXME|TBD)\b/i.test(value), `${at}.${field}.${lang}: contiene un marcador sin completar`);
}

function requireNoEmptyStrings(value, at) {
  if (typeof value === 'string') {
    assert.ok(value.trim().length > 0, `${at}: cadena vacia`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, i) => requireNoEmptyStrings(item, `${at}[${i}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) requireNoEmptyStrings(item, `${at}.${key}`);
  }
}

const INTERNAL_TERMS = [/ABDShared/, /Oleada /, /WASM/, /allocs/i, /Dsp[A-Z]/, /\.hpp\b/, /\.cpp\b/, /Pack ABD/];

test('metadata.description habla al musico y no filtra jerga interna', () => {
  for (const id of moduleIds) {
    const description = manifests[id].metadata.description ?? '';
    for (const term of INTERNAL_TERMS) {
      assert.ok(!term.test(description), `${id}.metadata.description: menciona un termino interno (${term})`);
    }
  }
});

test('metadata.description de los borradores wave2..wave7 tampoco filtra jerga interna', () => {
  const draftDirs = readdirSync('specs', { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^wave\d+$/.test(entry.name))
    .map((entry) => join('specs', entry.name));
  assert.ok(draftDirs.length > 0, 'no hay directorios wave*');
  let checked = 0;
  for (const dir of draftDirs) {
    for (const file of readdirSync(dir).filter((name) => name.endsWith('.module.json'))) {
      const path = join(dir, file);
      const manifest = JSON.parse(readFileSync(path, 'utf-8'));
      const description = manifest.metadata?.description ?? '';
      for (const term of INTERNAL_TERMS) {
        assert.ok(!term.test(description), `${path}: menciona un termino interno (${term})`);
      }
      checked += 1;
    }
  }
  assert.ok(checked > 0, 'no se ha revisado ningun borrador');
});

test('modules_help.json: LF puro, sin BOM y JSON valido', () => {
  const bytes = readFileSync(HELP_PATH);
  assert.ok(!bytes.slice(0, 3).equals(BOM), 'contiene BOM');
  assert.ok(!raw.includes(String.fromCharCode(13)), 'contiene CR');
  assert.equal(typeof help, 'object');
  assert.ok(!Array.isArray(help));
});

test('modules_help.json: una ficha por cada moduleId de specs/modules', () => {
  assert.ok(moduleIds.length > 0, 'no hay manifiestos');
  assert.deepEqual(Object.keys(help).sort(), moduleIds);
});

test('modules_help.json: cada ficha tiene exactamente los cuatro campos', () => {
  for (const id of moduleIds) {
    assert.ok(help[id] && typeof help[id] === 'object', `${id}: ficha ausente`);
    assert.deepEqual(Object.keys(help[id]).sort(), [...FIELDS].sort(), `${id}: campos inesperados`);
  }
});

test('modules_help.json: summary y signalFlow completos en ES y EN', () => {
  for (const id of moduleIds) {
    requireLangText(help[id], 'summary', 'es', 60, id);
    requireLangText(help[id], 'summary', 'en', 60, id);
    requireLangText(help[id], 'signalFlow', 'es', 40, id);
    requireLangText(help[id], 'signalFlow', 'en', 40, id);
  }
});

test('modules_help.json: 2-3 tips no vacios por idioma', () => {
  for (const id of moduleIds) {
    const { tips } = help[id];
    for (const lang of LANGS) {
      assert.ok(Array.isArray(tips?.[lang]), `${id}.tips.${lang}: falta el array`);
      assert.ok(tips[lang].length >= 2 && tips[lang].length <= 3, `${id}.tips.${lang}: ${tips[lang].length} consejos (se esperaban 2-3)`);
      tips[lang].forEach((tip, i) => requireLangText({ tips: { [lang]: tip } }, 'tips', lang, 15, `${id}[${i}]`));
    }
  }
});

test('modules_help.json: las referencias entre comillas existen en el manifiesto', () => {
  for (const id of moduleIds) {
    const manifest = manifests[id];
    const known = new Set([
      ...(manifest.ports ?? []).map((port) => port.id),
      ...Object.keys(manifest.params ?? {}),
    ]);
    const texts = [
      help[id].signalFlow.es,
      help[id].signalFlow.en,
      ...help[id].tips.es,
      ...help[id].tips.en,
    ];
    for (const text of texts) {
      for (const [, ref] of String(text).matchAll(/`([^`]+)`/g)) {
        assert.ok(known.has(ref), `${id}: cita \`${ref}\`, que no es puerto ni parametro del manifiesto`);
      }
    }
  }
});

test('modules_help.json: ksolotiNote coincide con export.profile y el objeto .axo', () => {
  const declaredObjects = new Set(
    Object.values(manifests)
      .map((manifest) => manifest.export?.axoloti?.object)
      .filter(Boolean),
  );
  for (const id of moduleIds) {
    const profile = manifests[id].export?.profile;
    const object = manifests[id].export?.axoloti?.object;
    assert.ok(isText(profile), `${id}: el manifiesto no declara export.profile`);
    for (const lang of LANGS) {
      const note = help[id].ksolotiNote?.[lang];
      assert.ok(note.includes(profile), `${id}.ksolotiNote.${lang}: no menciona el perfil ${profile}`);
      if (object) {
        assert.ok(note.includes('`' + object + '`'), `${id}.ksolotiNote.${lang}: no cita el objeto ${object}`);
      }
      for (const other of declaredObjects) {
        if (other !== object) {
          assert.ok(!note.includes('`' + other + '`'), `${id}.ksolotiNote.${lang}: cita el objeto ajeno ${other}`);
        }
      }
    }
  }
});

test('modules_help.json: ksolotiNote completo y sin campos vacios', () => {
  for (const id of moduleIds) {
    requireLangText(help[id], 'ksolotiNote', 'es', 10, id);
    requireLangText(help[id], 'ksolotiNote', 'en', 10, id);
    requireNoEmptyStrings(help[id], id);
  }
});
