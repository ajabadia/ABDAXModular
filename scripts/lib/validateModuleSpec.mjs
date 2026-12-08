// Validacion semantica estricta de specs/modules/<id>.module.json.
// Contrato: docs/09-formatos-y-manifiestos.md (9.2) y specs/schema/module.schema.json.
// Sin dependencias externas: solo JavaScript nativo de Node.js >= 20.

import {
  GRID_STEP_PX,
  ID_PATTERN,
  PROFILES,
  SKINS,
  checkMetadata,
  checkParams,
  checkPolyphonyCeilings,
  checkPorts,
  checkTelemetry,
  isObject,
  isOnGrid,
  isText,
} from './specRules.mjs';

// Recorre una lista opcional aplicando el mismo preambulo a cada elemento.
export function eachItem(list, where, fail, check) {
  if (list === undefined) return;
  if (!Array.isArray(list)) return fail(where, 'se esperaba una lista');
  list.forEach((item, index) => {
    const at = `${where}[${index}]`;
    if (!isObject(item)) return fail(at, 'se esperaba un objeto');
    check(item, at);
  });
}

function checkBridge(bridge, profile, portsById, fail) {
  if (profile === 'visual_thru' && bridge === undefined) fail('export.bypassBridge', 'es obligatorio con el perfil visual_thru');
  if (bridge === undefined) return;
  if (!isObject(bridge)) return fail('export.bypassBridge', 'se esperaba un objeto fromIn/toOut');
  const from = portsById.get(bridge.fromIn);
  if (from === undefined) fail('export.bypassBridge.fromIn', `no existe el puerto "${String(bridge.fromIn)}"`);
  else if (from !== 'in') fail('export.bypassBridge.fromIn', `el puerto "${bridge.fromIn}" no es una entrada`);
  const to = portsById.get(bridge.toOut);
  if (to === undefined) fail('export.bypassBridge.toOut', `no existe el puerto "${String(bridge.toOut)}"`);
  else if (to !== 'out') fail('export.bypassBridge.toOut', `el puerto "${bridge.toOut}" no es una salida`);
}

function checkMappedIds(map, where, knownIds, fail) {
  if (!isObject(map)) return fail(where, 'se esperaba un objeto mapa');
  for (const [key, value] of Object.entries(map)) {
    if (!knownIds.has(key)) fail(`${where}.${key}`, 'no existe en el manifiesto');
    if (!isText(value)) fail(`${where}.${key}`, 'se esperaba un nombre de objeto axoloti no vacio');
  }
}

function checkExport(block, paramIds, portsById, fail) {
  if (!isObject(block)) return fail('export', 'se esperaba un objeto');
  if (!PROFILES.includes(block.profile)) fail('export.profile', `valor no permitido: ${String(block.profile)}`);
  checkBridge(block.bypassBridge, block.profile, portsById, fail);
  if (block.axoloti === undefined) return;
  if (!isObject(block.axoloti)) return fail('export.axoloti', 'se esperaba un objeto');
  if (!isText(block.axoloti.object)) fail('export.axoloti.object', 'se esperaba el id de un objeto .axo');
  if (block.axoloti.paramMap !== undefined) checkMappedIds(block.axoloti.paramMap, 'export.axoloti.paramMap', paramIds, fail);
  if (block.axoloti.portMap !== undefined) checkMappedIds(block.axoloti.portMap, 'export.axoloti.portMap', portsById, fail);
  if (block.puredata !== undefined && (!isObject(block.puredata) || !isText(block.puredata.object))) fail('export.puredata.object', 'se esperaba el nombre de un objeto Pure Data');
}

function checkPoint(pos, where, fail) {
  if (!isObject(pos)) return fail(where, 'se esperaba { x, y }');
  for (const axis of ['x', 'y']) {
    if (!isOnGrid(pos[axis])) fail(`${where}.${axis}`, `${String(pos[axis])} no es un entero no negativo multiplo de ${GRID_STEP_PX} px`);
  }
}

function checkBox(size, where, fail) {
  if (!isObject(size)) return fail(where, 'se esperaba { w, h }');
  for (const axis of ['w', 'h']) {
    if (!isOnGrid(size[axis]) || size[axis] < GRID_STEP_PX) fail(`${where}.${axis}`, `${String(size[axis])} no es un entero multiplo de ${GRID_STEP_PX} px`);
  }
}

function checkUi(ui, paramIds, portsById, telemetryIds, fail) {
  if (ui === undefined) return;
  if (!isObject(ui)) return fail('ui', 'se esperaba un objeto');
  if (ui.skin !== undefined && !SKINS.includes(ui.skin)) fail('ui.skin', `valor no permitido: ${String(ui.skin)}`);
  if (ui.lockCustomSkin !== undefined && typeof ui.lockCustomSkin !== 'boolean') fail('ui.lockCustomSkin', 'se esperaba un booleano');

  const containers = new Set();
  if (ui.layout !== undefined && !isObject(ui.layout)) fail('ui.layout', 'se esperaba un objeto');
  else if (ui.layout !== undefined) {
    if (ui.layout.gridSnap !== undefined && ui.layout.gridSnap !== GRID_STEP_PX) fail('ui.layout.gridSnap', `debe ser ${GRID_STEP_PX}`);
    eachItem(ui.layout.containers, 'ui.layout.containers', fail, (container, at) => {
      if (typeof container.id !== 'string' || !ID_PATTERN.test(container.id)) fail(`${at}.id`, 'debe cumplir ^[a-z][a-z0-9_]*$');
      else if (containers.has(container.id)) fail(`${at}.id`, `id de contenedor duplicado: ${container.id}`);
      else containers.add(container.id);
      checkPoint(container.pos, `${at}.pos`, fail);
      checkBox(container.size, `${at}.size`, fail);
    });
  }

  eachItem(ui.controls, 'ui.controls', fail, (control, at) => {
    if (typeof control.id !== 'string' || !ID_PATTERN.test(control.id)) fail(`${at}.id`, 'debe cumplir ^[a-z][a-z0-9_]*$');
    if (control.bind !== undefined && !paramIds.has(control.bind)) fail(`${at}.bind`, `no existe el parametro "${String(control.bind)}"`);
    if (control.bindPort !== undefined && !portsById.has(control.bindPort)) fail(`${at}.bindPort`, `no existe el puerto "${String(control.bindPort)}"`);
    if (control.bindTelemetry !== undefined && !telemetryIds.has(control.bindTelemetry)) fail(`${at}.bindTelemetry`, `no existe la telemetria "${String(control.bindTelemetry)}"`);
    checkPoint(control.pos, `${at}.pos`, fail);
    const presentation = control.presentation;
    if (presentation === undefined) return;
    if (!isObject(presentation)) return fail(`${at}.presentation`, 'se esperaba un objeto');
    if (!isText(presentation.component)) fail(`${at}.presentation.component`, 'se esperaba texto no vacio');
    if (presentation.container !== undefined && !containers.has(presentation.container)) fail(`${at}.presentation.container`, `no existe el contenedor "${String(presentation.container)}"`);
    if (presentation.size !== undefined) checkBox(presentation.size, `${at}.presentation.size`, fail);
    eachItem(presentation.attachments, `${at}.presentation.attachments`, fail, (attachment, attachAt) => {
      if (!isText(attachment.type)) fail(`${attachAt}.type`, 'se esperaba texto no vacio');
    });
  });
}

export function validateModuleSpec(spec) {
  const errors = [];
  const fail = (where, message) => errors.push(`${where}: ${message}`);
  if (!isObject(spec)) return ['raiz: se esperaba un objeto JSON'];
  if (spec.schemaVersion !== '1.0') fail('schemaVersion', 'debe ser la cadena "1.0"');
  if (typeof spec.id !== 'string' || !ID_PATTERN.test(spec.id)) fail('id', 'debe cumplir ^[a-z][a-z0-9_]*$');
  checkMetadata(spec.metadata, fail);
  const paramIds = checkParams(spec.params, fail);
  checkPolyphonyCeilings(spec.polyphonyCeilings, spec.params, fail);
  const portsById = checkPorts(spec.ports, fail);
  checkTelemetry(spec.telemetry, fail);
  const telemetryIds = new Set(Array.isArray(spec.telemetry) ? spec.telemetry.map((t) => t?.id).filter(Boolean) : []);
  checkExport(spec.export, paramIds, portsById, fail);
  checkUi(spec.ui, paramIds, portsById, telemetryIds, fail);
  return errors;
}
