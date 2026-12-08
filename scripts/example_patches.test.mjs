import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, resolveExport } from './export/resolveExportGraph.mjs';
import { emitAxp } from './export/emitAxp.mjs';
import { parseAndValidateAbdmod } from '../WebUI/src/io/patchSerializer.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const catalog = loadCatalog(path.join(root, 'specs', 'modules'));
const FIXTURES = ['classic_mono_bass', 'pwm_acid_lead', 'lfo_sweep_pad', 'fm_metallic_perc', 'dub_chord_echo'];
const KSOLOTI_DIRS = ['C:/Users/ajaba/ksoloti/1.1.0/axoloti-factory/objects', 'C:/Users/ajaba/ksoloti/1.1.0/ksoloti-objects/objects'];

const loadAxoMeta = (type) => {
  for (const dir of KSOLOTI_DIRS) {
    const fp = path.join(dir, `${type}.axo`);
    if (!fs.existsSync(fp)) continue;
    const xml = fs.readFileSync(fp, 'utf8');
    const inlets = [...xml.matchAll(/<inlets>[\s\S]*?<\/inlets>/g)].flatMap((b) => [...b[0].matchAll(/name="([^"]+)"/g)].map((m) => m[1]));
    const outlets = [...xml.matchAll(/<outlets>[\s\S]*?<\/outlets>/g)].flatMap((b) => [...b[0].matchAll(/name="([^"]+)"/g)].map((m) => m[1]));
    return { inlets, outlets };
  }
  return null;
};

test('los 5 patches de ejemplo validan y exportan XML .axp valido contra Ksoloti 1.1.0', () => {
  const hasKsoloti = fs.existsSync(KSOLOTI_DIRS[0]);
  for (const slug of FIXTURES) {
    const filePath = path.join(root, 'specs', 'fixtures', `${slug}.abdmod`);
    const text = fs.readFileSync(filePath, 'utf8');
    assert.equal(text.includes('\r'), false, `${slug}.abdmod usa CRLF`);
    const parsed = parseAndValidateAbdmod(text, catalog);
    assert.equal(parsed.ok, true, `${slug} invalido: ${parsed.errors?.join(', ')}`);

    const xml = emitAxp(resolveExport({ catalog, patch: parsed.patch }), []);
    assert.match(xml, /<patch-1\.0 appVersion="1\.1\.0">/, `${slug}: falta raiz patch-1.0`);
    assert.match(xml, /<settings>\s*<subpatchmode>no<\/subpatchmode>\s*<\/settings>/, `${slug}: falta settings`);
    assert.match(xml, /<notes><\/notes>/, `${slug}: falta notes`);
    assert.match(xml, /<windowPos>/, `${slug}: falta windowPos`);

    const objTypes = new Map();
    for (const m of xml.matchAll(/<obj type="([^"]+)"(?:\s+uuid="([^"]+)")?\s+name="([^"]+)"/g)) {
      const [, type, uuid, name] = m;
      assert.ok(uuid && uuid.length >= 16, `${slug}: ${name} (${type}) sin uuid`);
      objTypes.set(name, type);
      if (hasKsoloti) assert.ok(loadAxoMeta(type), `${slug}: objeto ausente en Ksoloti 1.1.0: ${type}`);
    }
    assert.ok(objTypes.size >= 5, `${slug}: pocos objetos exportados`);

    if (hasKsoloti) {
      for (const net of xml.matchAll(/<net>([\s\S]*?)<\/net>/g)) {
        const src = net[1].match(/<source obj="([^"]+)" outlet="([^"]+)"\/>/);
        assert.ok(src, `${slug}: net sin source`);
        const srcMeta = loadAxoMeta(objTypes.get(src[1]));
        assert.ok(srcMeta.outlets.includes(src[2]), `${slug}: outlet ${src[2]} invalido en ${objTypes.get(src[1])}`);
        for (const dst of net[1].matchAll(/<dest obj="([^"]+)" inlet="([^"]+)"\/>/g)) {
          const dstMeta = loadAxoMeta(objTypes.get(dst[1]));
          assert.ok(dstMeta.inlets.includes(dst[2]), `${slug}: inlet ${dst[2]} invalido en ${objTypes.get(dst[1])}`);
        }
      }
    }
  }
});

test('el menu File carga el banco Ksoloti Portable sin dialogo de fichero', async () => {
  const { buildAbdmMenus } = await import('../WebUI/src/ui/abdmMenus.mjs');
  const item = buildAbdmMenus(false, {}).find((m) => Array.isArray(m.items) && m.items.some((i) => i.action === 'openPatch')).items.find((i) => i.action === 'openShowcaseBank');
  assert.ok(item, 'falta la entrada del banco Ksoloti Portable en File');
  assert.equal(item.label, 'Banco Ksoloti Portable');
  assert.equal(item.value, undefined, 'la carga debe ser directa, sin selector de fichero');
});

test('el menu File carga el banco de fabrica junto al Ksoloti Portable', async () => {
  const { buildAbdmMenus } = await import('../WebUI/src/ui/abdmMenus.mjs');
  const items = buildAbdmMenus(false, {}).find((m) => Array.isArray(m.items) && m.items.some((i) => i.action === 'openPatch')).items;
  const factory = items.find((i) => i.action === 'openFactoryBank');
  assert.ok(factory, 'falta la entrada del banco de fabrica en File');
  assert.equal(factory.id, 1109);
  assert.equal(factory.label, 'Banco de fabrica');
  assert.equal(factory.value, undefined, 'la carga debe ser directa, sin selector de fichero');
  const firstBank = items.findIndex((i) => i.action === 'openShowcaseBank');
  assert.deepEqual(items.slice(firstBank, firstBank + 3).map((i) => i.action), ['openShowcaseBank', 'openMutableBank', 'openFactoryBank'], 'los bancos en memoria van juntos en File');
  const navbar = fs.readFileSync(path.join(root, 'WebUI', 'src', 'ui', 'abdmNavbar.mjs'), 'utf8');
  assert.match(navbar, /openFactoryBank: \(\) => openBankManagerModal\(\{[^}]*initialBank: loadFactoryBankText/, 'abdmNavbar: openFactoryBank sin loadFactoryBankText');
});

test('las entradas de banco del menu File cargan en memoria sin pisar el banco guardado', async () => {
  const navbar = fs.readFileSync(path.join(root, 'WebUI', 'src', 'ui', 'abdmNavbar.mjs'), 'utf8');
  for (const [action, loader] of [['openFactoryBank', 'loadFactoryBankText'], ['openShowcaseBank', 'loadShowcaseBankText']]) {
    const call = navbar.match(new RegExp(`${action}: \\(\\) => openBankManagerModal\\(\\{[^}]*\\}`));
    assert.ok(call, `abdmNavbar: falta ${action}`);
    assert.match(call[0], new RegExp(`initialBank: ${loader}\\b`), `${action}: no carga ${loader}`);
    assert.match(call[0], /persistInitial: false/, `${action}: no debe guardar el banco al cargarlo`);
  }
  // El gestor abierto por el usuario (sin banco inicial) sigue guardando con el valor por defecto.
  assert.match(navbar, /openBankManager: \(\) => openBankManagerModal\(\{[^}]*\}\)/, 'abdmNavbar: falta openBankManager');
  assert.equal(/openBankManager: \(\) => openBankManagerModal\(\{[^}]*persistInitial/.test(navbar), false, 'openBankManager no debe pasar persistInitial');
});

test('el submenu de patches de ejemplo expone los 15 slugs reales', async () => {
  const { buildAbdmMenus } = await import('../WebUI/src/ui/abdmMenus.mjs');
  const fileMenu = buildAbdmMenus(false, {}).find((m) => Array.isArray(m.items) && m.items.some((i) => i.action === 'openPatch'));
  const examples = fileMenu.items.find((i) => i.submenu);
  assert.ok(examples, 'falta submenu de patches de ejemplo');
  assert.deepEqual(examples.submenu.map((s) => s.value), [
    ...FIXTURES,
    'supersaw_trance_pad', 'west_coast_fold', 'cz_dwgs_keys', 'vox_formant_choir', 'acid_sync_gate',
    'additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq',
  ]);
});
