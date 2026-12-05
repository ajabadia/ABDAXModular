// Presets en el directorio de trabajo: NativeFunctions del host nativo y, en el preview web, los
// endpoints del dev server. Sin ninguno de los dos quedan la descarga y el selector de fichero.
export const PRESET_SAVE_ENDPOINT = '/__dbg__/save-working-dir-file';
export const PRESET_LIST_ENDPOINT = '/__dbg__/list-working-dir-files';
export const PRESET_READ_ENDPOINT = '/__dbg__/read-working-dir-file';

const errorText = (err) => String(err?.message ?? err ?? '').trim();
const UNAVAILABLE = { ok: false, reason: 'unavailable' };
const fileNames = (data) => (Array.isArray(data) ? data : Array.isArray(data?.files) ? data.files : null);

// Un 404/405 (Vite dev, preview estatico, Standalone sin host) significa "no hay host que liste";
// cualquier otra respuesta se devuelve tal cual la contesta el endpoint.
const requestJson = async (url) => {
  let res;
  try {
    res = await fetch(url);
  } catch {
    return UNAVAILABLE;
  }
  if (res.status === 404 || res.status === 405) return UNAVAILABLE;
  const data = await res.json().catch(() => null);
  return data ?? UNAVAILABLE;
};

/** Nombres de preset del directorio, ordenados. `{ ok, files }` | `{ ok:false, reason:'unavailable' }`. */
export async function listPresetFiles({ bridge, dir, suffix } = {}) {
  if (!dir) return { ok: false, error: 'missing_path' };
  if (typeof bridge?.listWorkingDirFiles === 'function') {
    try {
      const res = await bridge.listWorkingDirFiles(dir, suffix);
      const files = fileNames(res);
      if (files) return { ok: true, files: [...files].sort((a, b) => String(a).localeCompare(String(b))) };
      if (res && res.ok === false) return { ok: false, error: errorText(res.error ?? res.reason ?? 'host') };
    } catch (err) {
      return { ok: false, error: errorText(err) };
    }
  }
  const data = await requestJson(`${PRESET_LIST_ENDPOINT}?dir=${encodeURIComponent(dir)}&suffix=${encodeURIComponent(suffix ?? '')}`);
  const files = fileNames(data);
  if (files) return { ok: true, files };
  if (data?.reason === 'unavailable') return UNAVAILABLE;
  return { ok: false, error: errorText(data?.error ?? 'list_failed') };
}

/** Contenido de un preset del directorio. `{ ok, text }` | `{ ok:false, reason:'unavailable' }`. */
export async function readPresetFile({ bridge, dir, fileName } = {}) {
  if (!dir || !fileName) return { ok: false, error: 'missing_path' };
  if (typeof bridge?.readWorkingDirFile === 'function') {
    try {
      const res = await bridge.readWorkingDirFile(dir, fileName);
      if (typeof res?.text === 'string') return { ok: true, text: res.text };
      if (res && res.ok === false) return { ok: false, error: errorText(res.error ?? res.reason ?? 'host') };
    } catch (err) {
      return { ok: false, error: errorText(err) };
    }
  }
  const data = await requestJson(`${PRESET_READ_ENDPOINT}?dir=${encodeURIComponent(dir)}&path=${encodeURIComponent(fileName)}`);
  if (typeof data?.text === 'string') return { ok: true, text: data.text };
  if (data?.reason === 'unavailable') return UNAVAILABLE;
  return { ok: false, error: errorText(data?.error ?? 'read_failed') };
}

/** Devuelve `{ ok, file }` o `{ ok:false, reason:'unavailable' }` / `{ ok:false, error }`. */
export async function savePresetFile({ bridge, dir, fileName, text } = {}) {
  if (!dir || !fileName) return { ok: false, error: 'missing_path' };
  const content = String(text ?? '');
  if (typeof bridge?.saveWorkingDirFile === 'function') {
    try {
      const res = await bridge.saveWorkingDirFile(dir, fileName, content);
      if (res && res.ok === false) return { ok: false, error: errorText(res.error ?? res.reason ?? 'host') };
      if (res === false) return { ok: false, error: 'host' };
      return { ok: true, file: res?.file ?? fileName };
    } catch (err) {
      return { ok: false, error: errorText(err) };
    }
  }
  let res;
  try {
    res = await fetch(PRESET_SAVE_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dir, path: fileName, content }),
    });
  } catch {
    return { ok: false, reason: 'unavailable' };
  }
  if (res.status === 404 || res.status === 405) return { ok: false, reason: 'unavailable' };
  const data = await res.json().catch(() => null);
  if (!data) return { ok: false, reason: 'unavailable' };
  if (!res.ok || data.ok !== true) return { ok: false, error: errorText(data.error ?? `HTTP ${res.status}`) };
  return { ok: true, file: data.file ?? fileName };
}
