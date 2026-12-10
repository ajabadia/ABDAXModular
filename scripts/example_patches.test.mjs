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

const flatItems = (list = []) => list.flatMap((i) => (i.submenu ? [i, ...flatItems(i.submenu)] : [i]));
const findFileMenu = (buildAbdmMenus) => buildAbdmMenus({}).find((m) => Array.isArray(m.items) && flatItems(m.items).some((i) => i.action === 'openPatch'));

test('el menu File no duplica bancos y la barra superior expone BANK MGR unificado', async () => {
  const { buildAbdmMenus } = await import('../WebUI/src/ui/abdmMenus.mjs');
  const banksGroup = findFileMenu(buildAbdmMenus).items.find((i) => i.id === 1100);
  assert.equal(banksGroup, undefined, 'no debe duplicarse Banks... en File');
  const navbar = fs.readFileSync(path.join(root, 'WebUI', 'src', 'ui', 'abdmNavbar.mjs'), 'utf8');
  assert.match(navbar, /abdm-bank-mgr-btn/, 'abdmNavbar debe exponer el boton BANK MGR en la barra superior');
  assert.match(navbar, /openModularUnifiedBankModal/, 'BANK MGR debe abrir la modal unificada');
});

test('el submenu de patches de ejemplo expone los 15 slugs reales', async () => {
  const { buildAbdmMenus } = await import('../WebUI/src/ui/abdmMenus.mjs');
  const fileMenu = findFileMenu(buildAbdmMenus);
  const examples = fileMenu.items.find((i) => i.id === 105);
  assert.ok(examples, 'falta submenu de patches de ejemplo');
  assert.deepEqual(examples.submenu.map((s) => s.value), [
    ...FIXTURES,
    'supersaw_trance_pad', 'west_coast_fold', 'cz_dwgs_keys', 'vox_formant_choir', 'acid_sync_gate',
    'additive_organ_bell', 'sync_duet_lead', 'generative_lfsr_perc', 'ambient_pink_notch', 'polyrhythm_counter_seq',
  ]);
});
