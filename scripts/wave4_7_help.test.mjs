// Valida specs/docs/wave4_7_help.json contra los manifiestos de specs/wave4 y specs/wave7.
// Uso: node --test scripts/wave4_7_help.test.mjs
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';

const HELP_PATH = 'specs/docs/wave4_7_help.json';
const WAVE_DIRS = ['specs/wave4', 'specs/wave7'];
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const LANGS = ['es', 'en'];
const FIELDS = ['summary', 'signalFlow', 'tips', 'ksolotiNote'];
const TIPS_PER_LANG = 3;

const raw = readFileSync(HELP_PATH, 'utf-8');
const help = JSON.parse(raw);

const manifests = Object.fromEntries(
  WAVE_DIRS.flatMap((dir) =>
    readdirSync(dir)
      .filter((file) => file.endsWith('.module.json'))
      .map((file) => {
        const manifest = JSON.parse(readFileSync(join(dir, file), 'utf-8'));
        return [manifest.id, manifest];
      }),
  ),
);

const moduleIds = Object.keys(manifests).sort();
const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const backtickRefs = (text) => [...String(text).matchAll(/`([^`]+)`/g)].map(([, ref]) => ref);

function requireText(entry, field, lang, minLength, at) {
  const value = entry[field]?.[lang];
  assert.ok(isText(value), `${at}.${field}.${lang}: falta o esta vacio`);
  assert.ok(
    value.trim().length >= minLength,
    `${at}.${field}.${lang}: demasiado corto (${value.trim().length} < ${minLength})`,
  );
  assert.ok(!/\b(?:TODO|FIXME|TBD)\b/i.test(value), `${at}.${field}.${lang}: contiene un marcador sin completar`);
}

test('wave4_7_help.json: LF puro, sin BOM y JSON valido', () => {
  const bytes = readFileSync(HELP_PATH);
  assert.ok(!bytes.slice(0, 3).equals(BOM), 'contiene BOM');
  assert.ok(!raw.includes(String.fromCharCode(13)), 'contiene CR');
  assert.equal(typeof help, 'object');
  assert.ok(!Array.isArray(help));
});

test('wave4_7_help.json: una ficha por modulo de wave4 y wave7', () => {
  assert.equal(moduleIds.length, 19, 'se esperaban 19 manifiestos en las dos oleadas');
  assert.deepEqual(Object.keys(help).sort(), moduleIds);
});

test('wave4_7_help.json: cada ficha tiene exactamente los cuatro campos', () => {
  for (const id of moduleIds) {
    assert.ok(help[id] && typeof help[id] === 'object', `${id}: ficha ausente`);
    assert.deepEqual(Object.keys(help[id]).sort(), [...FIELDS].sort(), `${id}: campos inesperados`);
  }
});

test('wave4_7_help.json: summary y signalFlow completos en ES y EN', () => {
  for (const id of moduleIds) {
    requireText(help[id], 'summary', 'es', 60, id);
    requireText(help[id], 'summary', 'en', 60, id);
    requireText(help[id], 'signalFlow', 'es', 40, id);
    requireText(help[id], 'signalFlow', 'en', 40, id);
  }
});

test('wave4_7_help.json: tres tips utiles por idioma', () => {
  for (const id of moduleIds) {
    const { tips } = help[id];
    for (const lang of LANGS) {
      assert.ok(Array.isArray(tips?.[lang]), `${id}.tips.${lang}: falta el array`);
      assert.equal(
        tips[lang].length,
        TIPS_PER_LANG,
        `${id}.tips.${lang}: ${tips[lang].length} consejos (se esperaban ${TIPS_PER_LANG})`,
      );
      tips[lang].forEach((tip, i) => requireText({ tips: { [lang]: tip } }, 'tips', lang, 15, `${id}[${i}]`));
    }
  }
});

test('wave4_7_help.json: las referencias entre comillas existen en el manifiesto', () => {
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
      for (const ref of backtickRefs(text)) {
        assert.ok(known.has(ref), `${id}: cita \`${ref}\`, que no es puerto ni parametro del manifiesto`);
      }
    }
  }
});

test('wave4_7_help.json: ksolotiNote coincide con export.profile y el objeto .axo', () => {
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
      assert.ok(isText(note), `${id}.ksolotiNote.${lang}: falta o esta vacio`);
      assert.ok(note.includes(profile), `${id}.ksolotiNote.${lang}: no menciona el perfil ${profile}`);
      if (object) {
        assert.ok(note.includes('`' + object + '`'), `${id}.ksolotiNote.${lang}: no cita el objeto ${object}`);
      }
      const foreign = backtickRefs(note).filter((ref) => declaredObjects.has(ref) && ref !== object);
      assert.equal(foreign.length, 0, `${id}.ksolotiNote.${lang}: cita el objeto ajeno ${foreign[0] ?? ''}`);
    }
  }
});

test('wave4_7_help.json: sin campos vacios ni marcadores pendientes', () => {
  for (const id of moduleIds) {
    requireText(help[id], 'ksolotiNote', 'es', 10, id);
    requireText(help[id], 'ksolotiNote', 'en', 10, id);
  }
});
