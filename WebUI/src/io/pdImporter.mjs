import { serializeAbdmod } from './patchSerializer.mjs';
import { PD_ALIASES, PD_MULTI_OUT, PD_PORTS, pdIgnoredKind, pdNameForModule, pdPortIndex } from './pdTables.mjs';
import { verifyPdTables } from './pdVerify.mjs';
import { buildCables, pdBusOf, pdPlacement } from './pdRouting.mjs';
import { parsePdText } from './pdParse.mjs';
import { parsePdTextFlattened } from './pdFlatten.mjs';
import { extractPdParams, extractPdTextParams, tally } from './pdImportParams.mjs';
import { DELAY_MODULE_ID, delayNameOf, delayTimeParam, isDelayObject, planDelayLines } from './pdDelayLines.mjs';

export { PD_ALIASES, PD_PORTS, parsePdText, parsePdTextFlattened, pdNameForModule, pdPortIndex, verifyPdTables };

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

// `vcf~` tiene dos salidas (bandpass y lowpass). Con la segunda se importa como multimode_svf,
// que tiene out_bp/out_lp en ese orden; sin ella sigue siendo `vcf` y emitPd no cambia.
const usesSvfLowpass = (parsed) => {
  const objects = new Map(parsed.objects.map((obj) => [obj.index, obj]));
  return new Set(parsed.connects
    .filter((conn) => conn.srcOut === 1 && objects.get(conn.srcObj)?.type === 'vcf~')
    .map((conn) => conn.srcObj));
};

const usesMultiChannelIo = (parsed) => {
  const multi = new Set();
  const objects = new Map(parsed.objects.map((obj) => [obj.index, obj]));
  for (const obj of parsed.objects) {
    if ((obj.type === 'adc~' || obj.type === 'dac~') && (obj.args?.length ?? 0) > 2) multi.add(obj.index);
  }
  for (const conn of parsed.connects) {
    if (conn.srcOut >= 2 && objects.get(conn.srcObj)?.type === 'adc~') multi.add(conn.srcObj);
    if (conn.dstIn >= 2 && objects.get(conn.dstObj)?.type === 'dac~') multi.add(conn.dstObj);
  }
  return multi;
};

export function importPdToAbdmod(pdText, catalogSpecs, { flatten = true } = {}) {
  const parsed = flatten ? parsePdTextFlattened(pdText) : parsePdText(pdText);
  const specs = asCatalog(catalogSpecs);
  const byId = new Map(specs.map((s) => [s.id, s]));
  const byPdObj = new Map();
  for (const s of specs) {
    const pdName = s?.export?.puredata?.object?.split(' ')[0];
    if (pdName && !byPdObj.has(pdName)) byPdObj.set(pdName, s);
  }

  const byPdIdx = new Map();
  const used = new Set();
  const modules = [];
  const unsupportedObjects = [];
  const ignoredObjects = [];
  const ignoredByKind = { message: 0, gui: 0, directive: 0 };
  const warnings = [];
  const reject = (type) => {
    unsupportedObjects.push({ name: type, type });
    warnings.push(`objeto Pd no soportado: ${type}`);
  };
  const rejectDelay = (obj) => {
    unsupportedObjects.push({ name: obj.type, type: obj.type });
    const name = delayNameOf(obj);
    warnings.push(name
      ? `linea de delay ${name}: ${obj.type} sin puerto equivalente`
      : `objeto Pd no soportado: ${obj.type}`);
  };

  // Lineas de delay: un modulo por linea. El escritor y el lector principal comparten instancia,
  // asi la entrada del uno y la salida del otro quedan en el mismo delay. Los taps extra se avisan.
  const delaySpec = byId.get(DELAY_MODULE_ID);
  const delay = planDelayLines(parsed.objects);
  const delayByIndex = new Map();
  let delaySeq = 0;
  for (const line of delay.lines.values()) {
    line.instanceId = `${DELAY_MODULE_ID}_${++delaySeq}`;
    used.add(line.instanceId);
    delayByIndex.set(line.writer.index, { line, reader: false });
    delayByIndex.set(line.primary.index, { line, reader: true });
  }
  const svfLow = usesSvfLowpass(parsed);
  const multiIo = usesMultiChannelIo(parsed);

  for (const obj of parsed.objects) {
    // s~ / r~ / throw~ / catch~ / s / r son puentes de bus, no modulos del rack.
    if (pdBusOf(obj)) continue;
    const hit = delayNameOf(obj) ? delayByIndex.get(obj.index) : null;
    if (hit) {
      if (!delaySpec) { rejectDelay(obj); continue; }
      const { line, reader } = hit;
      // El inlet 0 del lector es el tiempo de tap en Pd: va a time_cv, no a la entrada de audio.
      byPdIdx.set(obj.index, { instanceId: line.instanceId, spec: delaySpec, obj, ...(reader ? { portMap: { in: ['time_cv'] } } : {}) });
      if (reader) continue;
      const time = delayTimeParam(line.primary);
      modules.push({
        instanceId: line.instanceId,
        moduleId: DELAY_MODULE_ID,
        ...pdPlacement(obj),
        params: time === undefined ? {} : { time },
      });
      continue;
    }
    if (isDelayObject(obj) && delayNameOf(obj)) { rejectDelay(obj); continue; }
    const multiOut = PD_MULTI_OUT[obj.type];
    const multiIoId = multiIo.has(obj.index) ? (obj.type === 'adc~' ? 'audio_in_8' : 'audio_out_8') : null;
    const spec = (multiIoId ? byId.get(multiIoId) : null)
      || (multiOut && svfLow.has(obj.index) ? byId.get(multiOut.moduleId) : null)
      || byId.get(PD_ALIASES[obj.type]) || byPdObj.get(obj.type);
    if (!spec) {
      // GUI, mensaje/datos y directivas sin modulo: no son huecos de DSP.
      const kind = pdIgnoredKind(obj.type);
      if (kind) {
        ignoredObjects.push({ type: obj.type, kind });
        ignoredByKind[kind] += 1;
        continue;
      }
      reject(obj.type);
      continue;
    }
    let n = 1;
    let instanceId = `${spec.id}_${n}`;
    while (used.has(instanceId)) { n++; instanceId = `${spec.id}_${n}`; }
    used.add(instanceId);
    byPdIdx.set(obj.index, { instanceId, spec, obj });
    const textParams = extractPdTextParams(obj, spec);
    modules.push({
      instanceId,
      moduleId: spec.id,
      ...pdPlacement(obj),
      params: extractPdParams(obj, spec),
      ...(Object.keys(textParams).length > 0 ? { textParams } : {}),
    });
  }

  const routed = buildCables({ parsed, byPdIdx, specsById: byId });
  // Los mixers automaticos no cuentan como objetos Pd mapeados.
  const mappedCount = modules.length;
  modules.push(...routed.auxiliaryModules);

  // Los subpatches comparten coordenadas locales; si al aplanarlos caen en el
  // mismo hueco, desplazar el ancla mantiene los cables y evita solapes.
  const occupied = new Set();
  for (const mod of modules) {
    let hpPos = mod.hpPos;
    while (occupied.has(`${mod.row}:${hpPos}`)) hpPos += 1;
    mod.hpPos = hpPos;
    occupied.add(`${mod.row}:${hpPos}`);
  }
  warnings.push(...routed.warnings);
  // Un subpatch que el aplanado deja fuera por su ancestro no desaparece sin decirlo.
  for (const gap of parsed.flattenGaps ?? []) warnings.push(`subpatch descartado: ${gap.canvas} (${gap.objects} objetos)`);

  const patch = serializeAbdmod({
    metadata: { name: 'Imported Pure Data Patch', notes: parsed.notes },
    engine: { polyphonyVoices: 1 },
    modules,
    cables: routed.cables,
  });
  const unsupportedByType = tally(unsupportedObjects.map((o) => o.type)).map(([type, count]) => ({ type, count }));
  const warningGroups = tally(warnings).map(([message, count]) => ({ message, count }));
  // `ignoredCount`/`ignoredByKind` son la unica traza de los objetos que no llegan a
  // `unsupportedObjects`: sin ellos desaparecen del resumen como si no existieran.
  return { patch, mappedCount, unsupportedObjects, unsupportedByType, ignoredObjects, ignoredByKind, ignoredCount: ignoredObjects.length, warnings, warningGroups, parsed, busLinks: routed.busLinks, dropped: routed.dropped, droppedPorts: routed.droppedPorts };
}
