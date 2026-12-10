// Parametros de texto de un modulo: normalizacion al guardar y reglas al validar.

const isTextParam = (spec, key) => spec?.params?.[key]?.type === 'text';
const maxLengthOf = (spec, key) => spec?.params?.[key]?.maxLength ?? 128;

/** Copia solo los valores de texto; devuelve null si no hay nada que guardar. */
export function normalizeTextParams(textParams) {
  if (!textParams || typeof textParams !== 'object' || Array.isArray(textParams)) return null;
  return Object.fromEntries(Object.entries(textParams).map(([key, value]) => [key, String(value ?? '')]));
}

/** Solo acepta parametros de texto declarados por el manifiesto y textos dentro de maxLength. */
export function checkTextParams(textParams, iid, spec, errors) {
  if (textParams === undefined) return;
  if (typeof textParams !== 'object' || textParams === null || Array.isArray(textParams)) {
    errors.push(`textParams invalido en ${iid}`);
    return;
  }
  for (const [key, value] of Object.entries(textParams)) {
    if (!isTextParam(spec, key)) errors.push(`textParams.${key}: ${iid} no declara ese parametro de texto`);
    else if (typeof value !== 'string') errors.push(`textParams.${key} en ${iid}: se esperaba texto`);
    else if (value.length > maxLengthOf(spec, key)) errors.push(`textParams.${key} en ${iid}: pasa de ${maxLengthOf(spec, key)} caracteres`);
  }
}
