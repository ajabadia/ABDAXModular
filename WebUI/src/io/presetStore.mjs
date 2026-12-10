// Presets persistidos en el directorio de trabajo: nombres, rutas y validacion de patch presets.
// Sin DOM ni sistema de ficheros: la escritura la hacen el host nativo o el dev preview server.
import { parseAndValidateAbdmod } from './patchSerializer.mjs';
export const PRESET_ROOT = 'Presets';
export const MODULAR_SUBDIR = 'ABDSynths/ABDModular';

export const modularWorkDir = (workingDirectory) => {
  const base = String(workingDirectory ?? '').trim().replace(/[\\/]+$/, '');
  if (!base) return '';
  const norm = base.replace(/\\/g, '/');
  if (/\/abdsynths\/abdmodular$/i.test(norm)) return norm;
  return `${norm}/${MODULAR_SUBDIR}`;
};

export const PRESET_KINDS = {
  module: { subdir: 'Modules', suffix: '.modulepreset.json', format: 'abdm-module-preset' },
  patch: { subdir: 'Patches', suffix: '.patchpreset.json', format: 'abdm-patch-preset', version: 1 },
  selection: { subdir: 'Selections', suffix: '.selectionpreset.json', format: 'abdm-selection', version: 1 },
};

export const sanitizePresetName = (name) => {
  const clean = String(name ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9 ._-]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[ .-]+|[ .-]+$/g, '');
  return clean || 'preset';
};

/** `<workingDirectory>/ABDSynths/ABDModular/Presets/<Modules|Patches>`; cadena vacia si no hay directorio configurado. */
export const presetDir = (kind, workingDirectory) => {
  const base = modularWorkDir(workingDirectory);
  if (!base || !PRESET_KINDS[kind]) return '';
  return `${base}/${PRESET_ROOT}/${PRESET_KINDS[kind].subdir}`;
};

export const presetFileName = (kind, name) => `${sanitizePresetName(name)}${PRESET_KINDS[kind].suffix}`;

/** Preset de patch completo: el .abdmod serializado tal cual, con nombre y fecha. */
export const buildPatchPreset = ({ name, patch, createdAt = new Date().toISOString() }) => `${JSON.stringify({
  format: PRESET_KINDS.patch.format,
  version: PRESET_KINDS.patch.version,
  name: String(name ?? ''),
  createdAt,
  patch,
}, null, 2)}\n`;

export const validatePatchPreset = (jsonText, specsById) => {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return { ok: false, reason: 'invalid', detail: `JSON: ${err.message}` };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid', detail: 'objeto JSON' };
  }
  if (parsed.format !== PRESET_KINDS.patch.format) {
    return { ok: false, reason: 'invalid', detail: `format ${String(parsed.format)}` };
  }
  if (parsed.version !== PRESET_KINDS.patch.version) {
    return { ok: false, reason: 'invalid', detail: `version ${String(parsed.version)}` };
  }
  if (!Array.isArray(parsed.patch?.rack?.modules)) {
    return { ok: false, reason: 'invalid', detail: 'patch.rack.modules' };
  }
  // Sin specs solo se comprueba la forma; con specs se delega en el validador del patch,
  // que ya revisa existencia y direccion de cada puerto del cable.
  if (specsById) {
    const checked = parseAndValidateAbdmod(parsed.patch, specsById);
    if (!checked.ok) return { ok: false, reason: 'invalid', detail: checked.errors[0] };
  }
  return { ok: true, preset: parsed };
};
