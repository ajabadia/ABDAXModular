// Constantes y reglas del contrato .module.json (docs/09, 9.2).

export const ID_PATTERN = /^[a-z][a-z0-9_]*$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export const FAMILIES = Object.freeze(['osc', 'filter', 'env', 'lfo', 'vca', 'fx', 'utility', 'io', 'sequencer', 'telemetry']);
export const SKINS = Object.freeze(['inherit', 'moog', 'doepfer', 'industrial', 'juno', 'ms2000', 'ms2000-light', 'cz101', 'deepmind']);
export const PROFILES = Object.freeze(['portable', 'visual_thru', 'visual_tap', 'desktop_only']);
export const PORT_DIRECTIONS = Object.freeze(['in', 'out']);
export const PORT_TYPES = Object.freeze(['audio', 'cv', 'gate', 'trig']);
export const TELEMETRY_KINDS = Object.freeze(['scalar', 'led', 'scope_tap']);
export const GRID_STEP_PX = 5;
export const DEFAULT_TEXT_MAX_LENGTH = 128;
export const MAX_TEXT_LENGTH = 1024;

export const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
export const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);
export const isText = (value) => typeof value === 'string' && value.trim().length > 0;
export const isOnGrid = (value) => Number.isInteger(value) && value >= 0 && value % GRID_STEP_PX === 0;

// Orden determinista compartido por ambos emisores (C++ y TS).
export const bySpecId = (left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
export const byParamName = ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0);

export function checkMetadata(metadata, fail) {
  if (!isObject(metadata)) return fail('metadata', 'se esperaba un objeto');
  if (!isText(metadata.name)) fail('metadata.name', 'se esperaba texto no vacio');
  if (!FAMILIES.includes(metadata.family)) fail('metadata.family', `valor no permitido: ${String(metadata.family)}`);
  if (typeof metadata.version !== 'string' || !VERSION_PATTERN.test(metadata.version)) fail('metadata.version', 'se esperaba una version semver tipo 1.0.0');
  if (metadata.description !== undefined && typeof metadata.description !== 'string') fail('metadata.description', 'se esperaba texto');
  if (metadata.defaultSkin !== undefined && !SKINS.includes(metadata.defaultSkin)) fail('metadata.defaultSkin', `valor no permitido: ${String(metadata.defaultSkin)}`);
  if (metadata.tags !== undefined) {
    if (!Array.isArray(metadata.tags)) fail('metadata.tags', 'se esperaba una lista de textos');
    else {
      metadata.tags.forEach((tag, index) => { if (!isText(tag)) fail(`metadata.tags[${index}]`, 'se esperaba texto no vacio'); });
      if (new Set(metadata.tags).size !== metadata.tags.length) fail('metadata.tags', 'no admite etiquetas repetidas');
    }
  }
  if (!isObject(metadata.rack)) fail('metadata.rack', 'se esperaba un objeto con hp');
  else if (!Number.isInteger(metadata.rack.hp) || metadata.rack.hp < 2) fail('metadata.rack.hp', 'se esperaba un entero mayor o igual que 2');
}

function checkChoices(param, where, rangeOk, fail) {
  const { choices, min, max } = param;
  if (!Array.isArray(choices) || choices.length === 0) return fail(`${where}.choices`, 'se esperaba una lista con al menos una opcion');
  const values = new Set();
  choices.forEach((choice, index) => {
    const at = `${where}.choices[${index}]`;
    if (!isObject(choice)) return fail(at, 'se esperaba un objeto label/value');
    if (!isText(choice.label)) fail(`${at}.label`, 'se esperaba texto no vacio');
    if (!isNumber(choice.value)) return fail(`${at}.value`, 'se esperaba un numero finito');
    if (values.has(choice.value)) fail(`${at}.value`, `valor de opcion duplicado: ${choice.value}`);
    values.add(choice.value);
    if (rangeOk && (choice.value < min || choice.value > max)) fail(`${at}.value`, `${choice.value} queda fuera de [${min}, ${max}]`);
  });
  if (isNumber(param.default) && !values.has(param.default)) fail(`${where}.default`, 'debe coincidir con el value de una opcion');
}

// Parametro de texto (tipo "text"): sin min/max ni opciones; solo label, default y maxLength.
function checkTextParam(param, where, fail) {
  for (const key of ['min', 'max', 'step', 'exponent', 'units', 'choices']) {
    if (param[key] !== undefined) fail(`${where}.${key}`, 'no aplica a un parametro de texto');
  }
  if (typeof param.default !== 'string') fail(`${where}.default`, 'se esperaba texto');
  if (param.maxLength !== undefined && (!Number.isInteger(param.maxLength) || param.maxLength < 1 || param.maxLength > MAX_TEXT_LENGTH)) {
    fail(`${where}.maxLength`, `se esperaba un entero entre 1 y ${MAX_TEXT_LENGTH}`);
  }
  const maxLength = param.maxLength ?? DEFAULT_TEXT_MAX_LENGTH;
  if (typeof param.default === 'string') {
    if (param.default.includes('\0')) fail(`${where}.default`, 'no admite el caracter NUL');
    else if (param.default.length > maxLength) fail(`${where}.default`, `no puede pasar de ${maxLength} caracteres (maxLength)`);
  }
}

export function checkParams(params, fail) {
  const ids = new Set();
  if (!isObject(params)) {
    fail('params', 'se esperaba un objeto mapa de parametros');
    return ids;
  }
  for (const [name, param] of Object.entries(params)) {
    const where = `params.${name}`;
    if (!ID_PATTERN.test(name)) fail(where, 'la clave debe cumplir ^[a-z][a-z0-9_]*$');
    ids.add(name);
    if (!isObject(param)) { fail(where, 'se esperaba un objeto'); continue; }
    if (!isText(param.label)) fail(`${where}.label`, 'se esperaba texto no vacio');
    if (param.type !== undefined && param.type !== 'text') fail(`${where}.type`, 'unico tipo admitido: "text"');
    if (param.type === 'text') {
      checkTextParam(param, where, fail);
      continue;
    }
    const rangeOk = isNumber(param.min) && isNumber(param.max);
    if (!rangeOk) fail(where, 'min y max deben ser numeros finitos');
    else if (!(param.min < param.max)) fail(where, `min (${param.min}) debe ser menor que max (${param.max})`);
    if (!isNumber(param.default)) fail(`${where}.default`, 'se esperaba un numero finito');
    else if (rangeOk && (param.default < param.min || param.default > param.max)) fail(`${where}.default`, `${param.default} queda fuera de [${param.min}, ${param.max}]`);
    if (param.step !== undefined && (!isNumber(param.step) || param.step <= 0)) fail(`${where}.step`, 'debe ser un numero mayor que 0');
    if (param.exponent !== undefined && (!isNumber(param.exponent) || param.exponent <= 0)) fail(`${where}.exponent`, 'debe ser un numero mayor que 0');
    if (param.units !== undefined && typeof param.units !== 'string') fail(`${where}.units`, 'se esperaba texto');
    if (param.choices !== undefined) checkChoices(param, where, rangeOk, fail);
    if (param.maxLength !== undefined) fail(`${where}.maxLength`, 'solo aplica a un parametro de texto');
  }
  return ids;
}

export function checkPorts(ports, fail) {
  const byId = new Map();
  if (!Array.isArray(ports)) {
    fail('ports', 'se esperaba una lista de puertos');
    return byId;
  }
  ports.forEach((port, index) => {
    const where = `ports[${index}]`;
    if (!isObject(port)) return fail(where, 'se esperaba un objeto');
    if (typeof port.id !== 'string' || !ID_PATTERN.test(port.id)) fail(`${where}.id`, 'debe cumplir ^[a-z][a-z0-9_]*$');
    else if (byId.has(port.id)) fail(`${where}.id`, `id de puerto duplicado: ${port.id}`);
    else byId.set(port.id, port.direction);
    if (!isText(port.label)) fail(`${where}.label`, 'se esperaba texto no vacio');
    if (!PORT_DIRECTIONS.includes(port.direction)) fail(`${where}.direction`, `debe ser "in" o "out": ${String(port.direction)}`);
    if (!PORT_TYPES.includes(port.type)) fail(`${where}.type`, `debe ser audio, cv, gate o trig: ${String(port.type)}`);
  });
  return byId;
}

// Opcional: techo de polifonia por indice de modelo (voces maximas a la vez).
// Si el manifiesto declara `params.model` con opciones, la lista debe cubrir
// exactamente un techo por modelo.
export function checkPolyphonyCeilings(ceilings, params, fail) {
  if (ceilings === undefined) return;
  if (!Array.isArray(ceilings) || ceilings.length === 0) return fail('polyphonyCeilings', 'se esperaba una lista no vacia de enteros');
  const model = isObject(params) ? params.model : undefined;
  if (isObject(model) && Array.isArray(model.choices) && ceilings.length !== model.choices.length)
    fail('polyphonyCeilings', `se esperaban ${model.choices.length} techos (uno por modelo) y hay ${ceilings.length}`);
  ceilings.forEach((voices, index) => {
    if (!Number.isInteger(voices) || voices < 1 || voices > 64) fail(`polyphonyCeilings[${index}]`, 'se esperaba un entero entre 1 y 64');
  });
}

export function checkTelemetry(telemetry, fail) {
  if (telemetry === undefined) return;
  if (!Array.isArray(telemetry)) return fail('telemetry', 'se esperaba una lista');
  const ids = new Set();
  telemetry.forEach((entry, index) => {
    const where = `telemetry[${index}]`;
    if (!isObject(entry)) return fail(where, 'se esperaba un objeto');
    if (typeof entry.id !== 'string' || !ID_PATTERN.test(entry.id)) fail(`${where}.id`, 'debe cumplir ^[a-z][a-z0-9_]*$');
    else if (ids.has(entry.id)) fail(`${where}.id`, `id de telemetria duplicado: ${entry.id}`);
    else ids.add(entry.id);
    if (!TELEMETRY_KINDS.includes(entry.kind)) fail(`${where}.kind`, `debe ser scalar, led o scope_tap: ${String(entry.kind)}`);
  });
}
