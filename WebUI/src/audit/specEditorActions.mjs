export function applyModuleSpecJson({ jsonText, specsById, onApplied, onNotice } = {}) {
  try {
    const parsed = JSON.parse(String(jsonText || ''));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.id !== 'string' || !parsed.id.trim()) {
      throw new Error('Falta "id" valido en el manifiesto');
    }
    if (!parsed.metadata?.rack || !Number.isFinite(Number(parsed.metadata.rack.hp))) {
      throw new Error('Falta "metadata.rack.hp" numerico');
    }
    if (!parsed.params || typeof parsed.params !== 'object' || !parsed.ports || typeof parsed.ports !== 'object') {
      throw new Error('Faltan secciones "params" o "ports"');
    }
    specsById?.set?.(parsed.id, parsed);
    onApplied?.(parsed);
    onNotice?.(`Manifiesto ${parsed.id} aplicado en vivo al rack`);
    return { ok: true, spec: parsed };
  } catch (err) {
    onNotice?.(`JSON invalido: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

export async function saveModuleSpecJson({ jsonText, specId, onNotice } = {}) {
  let parsed;
  try {
    parsed = JSON.parse(String(jsonText || ''));
  } catch (err) {
    onNotice?.(`JSON invalido: ${err.message}`);
    return { ok: false, error: err.message };
  }
  const cleanId = String(parsed?.id || specId || '').trim();
  if (!/^[a-z0-9_]+$/.test(cleanId)) {
    onNotice?.('ID de modulo invalido para guardar');
    return { ok: false, error: 'invalid_id' };
  }
  const formatted = `${JSON.stringify(parsed, null, 2)}\n`;
  try {
    const resp = await fetch('/__dbg__/save-spec', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: cleanId, content: formatted }),
    });
    if (resp.ok) {
      onNotice?.(`Guardado specs/modules/${cleanId}.module.json`);
      return { ok: true, mode: 'server' };
    }
  } catch { /* fallback a descarga */ }

  const blob = new Blob([formatted], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cleanId}.module.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  onNotice?.(`Descargado ${cleanId}.module.json`);
  return { ok: true, mode: 'download' };
}
