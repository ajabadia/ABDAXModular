/**
 * Pipeline unico de entrada de ficheros: rack, stage y selector "Archivo -> Abrir" pasan por aqui.
 * Un solo sitio decide formato y destino. Con Alt, un .abdmod se suma al rack en vez de sustituirlo.
 * Las modales se cargan en diferido para poder probar el pipeline sin DOM.
 */
import { t } from '../i18n/abdmI18n.mjs';
import { importPchFile } from './pchImportFlow.mjs';

// Formato de un fichero: manda la extension y, si no la hay, el contenido.
export function detectDropFormat(name, text = '') {
  const lower = String(name ?? '').toLowerCase();
  if (lower.endsWith('.abdmodbank')) return 'bank';
  if (lower.endsWith('.abdmod')) return 'abdmod';
  if (lower.endsWith('.axp') || lower.endsWith('.axs')) return 'axp';
  if (lower.endsWith('.pd')) return 'pd';
  if (lower.endsWith('.pch')) return 'pch';
  const head = String(text ?? '').slice(0, 4000);
  if (/^\s*#N\s+canvas\b/i.test(head)) return 'pd';
  if (/\[ModuleDump\]/i.test(head)) return 'pch';
  if (/^\s*<(patch|axolotl)/i.test(head)) return 'axp';
  if (/"format"\s*:\s*"abdmodbank"/.test(head)) return 'bank';
  if (/"format"\s*:\s*"abdmod"/.test(head)) return 'abdmod';
  return '';
}

/**
 * Suma un patch al estado actual: instancias renombradas sin colision (m_vco -> m_vco_2) y cables
 * reetiquetados hacia las instancias nuevas. Metadata y macros del rack actual se conservan.
 */
export function mergeRackAppend(current, incoming) {
  const used = new Set((current?.rack?.modules ?? []).map((m) => m.instanceId));
  const remap = new Map();
  const modules = (incoming?.rack?.modules ?? []).map((m) => {
    const base = String(m.instanceId ?? m.moduleId);
    let id = base;
    if (used.has(id)) {
      let n = 2;
      while (used.has(`${base}_${n}`)) n += 1;
      id = `${base}_${n}`;
    }
    used.add(id);
    remap.set(base, id);
    return { ...m, instanceId: id };
  });
  const taken = new Set((current?.cables ?? []).map((c) => c.id));
  const cables = (incoming?.cables ?? []).map((cable, index) => {
    let id = `ca${index + 1}`;
    while (taken.has(id)) id = `${id}x`;
    taken.add(id);
    const move = (end) => ({ ...end, instance: remap.get(end?.instance) ?? end?.instance });
    return { ...cable, id, from: move(cable.from), to: move(cable.to) };
  });
  return {
    ...(current ?? {}),
    rack: { ...(current?.rack ?? {}), modules: [...(current?.rack?.modules ?? []), ...modules] },
    cables: [...(current?.cables ?? []), ...cables],
  };
}

/** Carga un patch validado: aplica (o suma, con mode append), apila en el historial y avisa. */
export function createPatchLoader({ parse, specsById, applySnapshot, history, snapshot, notices, onLoaded } = {}) {
  return (rawText, opts = {}) => {
    const res = parse(rawText, specsById);
    if (!res.ok) {
      // El drop pasa `report:false`: el pipeline avisa con el nombre del fichero y no dos veces.
      if (opts.report !== false) notices?.reportLoadFailure(opts.fileName ?? 'patch', res.errors ?? []);
      return res;
    }
    const fileName = opts.fileName ?? res.patch?.metadata?.name ?? 'patch';
    if (opts.mode === 'append' && typeof applySnapshot === 'function' && typeof snapshot === 'function') {
      applySnapshot(mergeRackAppend(snapshot(), res.patch));
      history?.push?.(snapshot(), `append ${fileName}`, { nowMs: Date.now() });
      onLoaded?.(res.patch, fileName, 'append');
      return res;
    }
    applySnapshot(res.patch);
    const surfaces = globalThis.window?.__abdmSurfaces;
    for (const [k, s] of Object.entries(res.patch.surfaces || {})) surfaces?.[k]?.importState?.(s);
    if (!res.patch.surfaces?.deck) surfaces?.deck?.importState?.(null);
    // Un drop/abrir es reversible: se apila en vez de reiniciar la linea base del historial.
    history?.push?.(snapshot(), `drop ${fileName}`, { nowMs: Date.now() });
    onLoaded?.(res.patch, fileName);
    return res;
  };
}

const loadImportModal = async () => (await import('../ui/axpImportModal.mjs')).openAxpImportConfirmModal;
const loadBankModal = async () => (await import('../ui/bankManagerModal.mjs')).openBankManagerModal;

export function createFileDropPipeline({ loadPatch, getRackState, specsById, onNotice, onSummary, openImport, openBank, onLoadError, onLoaded } = {}) {
  // Devuelve null cuando no hay flujo para el formato.
  const route = async (format, text, fileName, mode) => {
    if (format === 'abdmod') return { format, patch: await loadPatch?.(text, { fileName, report: false, mode }) };
    if (format === 'bank') {
      const open = openBank ?? await loadBankModal();
      // Sin persistInitial: el banco se abre en memoria y no pisa el guardado hasta confirmarlo.
      await open({ getRackState, onNotice, initialBank: () => text, persistInitial: false });
      return { format };
    }
    if (format === 'axp' || format === 'pd') {
      const open = openImport ?? await loadImportModal();
      open({
        ...(format === 'pd' ? { pdText: text } : { xmlText: text }),
        specsById,
        onNotice,
        onConfirm: (res) => loadPatch?.(JSON.stringify(res.patch), { fileName: 'confirm' }),
      });
      return { format };
    }
    if (format === 'pch') {
      const res = importPchFile(text, fileName, specsById);
      if (!res.ok) return { format, errors: res.errors };
      // El .pch no pasa por modal: se importa directo y el aviso resume lo que ha entrado.
      return { format, patch: await loadPatch?.(res.patchText, { fileName, report: false, mode }), summary: res.summary };
    }
    return null;
  };

  // Un drop puede traer varios ficheros: se carga el primero y se avisa de los ignorados.
  const handleFiles = async (files, { mode = 'replace' } = {}) => {
    const list = Array.from(files ?? []);
    if (!list.length) return false;
    const [first] = list;
    const text = await first.text();
    const res = await route(detectDropFormat(first.name, text), text, first.name, mode);
    let ok = true;
    if (!res) { onNotice?.(t('rack.dropUnsupported', { file: first.name })); ok = false; }
    // loadPatch devuelve { ok:false, errors } cuando el validador rechaza el fichero.
    else if (res.patch && res.patch.ok === false) { onLoadError?.(first.name, res.patch.errors ?? []); ok = false; }
    else if (res.errors) { onLoadError?.(first.name, res.errors); ok = false; }
    else if (res.format === 'abdmod' || res.format === 'pch') onLoaded?.(first.name, mode);
    // El resumen del import va como aviso propio; sin `onSummary` cae al canal de log de siempre.
    if (ok && res?.summary) (onSummary ?? onNotice)?.(res.summary, 'info');
    if (list.length > 1) {
      const rest = list.length - 1;
      onNotice?.(t(rest === 1 ? 'rack.dropBatchOne' : 'rack.dropBatchMany', { file: first.name, n: rest }));
    }
    return ok;
  };

  // Zona de drop. El rack ademas pinta el anillo y reclama el evento para que el stage no repita la carga.
  const bindSurface = (el, ring = false) => {
    if (!el) return () => {};
    const clearRing = () => { el.removeAttribute('data-drop-active'); el.removeAttribute('data-drop-mode'); el.removeAttribute('data-drop-hint'); };
    const onOver = (e) => {
      const append = Boolean(e.altKey);
      // El stage no pinta anillo, pero el gesto con Alt es el mismo: anuncia append y limpia al salir.
      if (!ring) {
        e.preventDefault();
        if (!append) return clearRing();
        el.setAttribute('data-drop-active', 'true');
        el.setAttribute('data-drop-mode', 'append');
        el.setAttribute('data-drop-hint', t('rack.dropAppendHint'));
        return;
      }
      if (!Array.from(e.dataTransfer?.types ?? []).includes('Files')) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = append ? 'link' : 'copy';
      el.setAttribute('data-drop-active', 'true');
      el.setAttribute('data-drop-mode', append ? 'append' : 'replace');
      // La etiqueta del anillo se resuelve aqui para que siga al idioma activo.
      if (append) el.setAttribute('data-drop-hint', t('rack.dropAppendHint'));
      else el.removeAttribute('data-drop-hint');
    };
    // Salir hacia un hijo no cierra la zona; solo al abandonar el contenedor.
    const onLeave = (e) => { if (!e.relatedTarget || !el.contains?.(e.relatedTarget)) clearRing(); };
    const onDrop = async (e) => {
      e.preventDefault();
      if (ring) e.stopPropagation();
      const mode = e.altKey ? 'append' : 'replace';
      clearRing();
      await handleFiles(e.dataTransfer?.files, { mode });
    };
    el.addEventListener('dragover', onOver);
    el.addEventListener('dragleave', onLeave);
    el.addEventListener('drop', onDrop);
    return () => {
      el.removeEventListener('dragover', onOver);
      el.removeEventListener('dragleave', onLeave);
      el.removeEventListener('drop', onDrop);
    };
  };

  // Selector "Archivo -> Abrir": no hay modificador al elegir fichero, asi que siempre reemplaza.
  const bindInput = (input) => {
    if (!input) return () => {};
    const onChange = async () => { const files = input.files; input.value = ''; await handleFiles(files); };
    input.addEventListener('change', onChange);
    return () => input.removeEventListener('change', onChange);
  };

  return { handleFiles, bindDropTarget: (el) => bindSurface(el, true), bindStage: (el) => bindSurface(el), bindInput };
}
