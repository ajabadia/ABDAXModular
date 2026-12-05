import { serializeAbdmod } from './patchSerializer.mjs';
import { PD_ALIASES, PD_PORTS, pdNameForModule, pdPortIndex, verifyPdTables } from './pdTables.mjs';

export { PD_ALIASES, PD_PORTS, pdNameForModule, pdPortIndex, verifyPdTables };

const asCatalog = (catalogSpecs) => {
  if (catalogSpecs instanceof Map) return [...catalogSpecs.values()];
  if (Array.isArray(catalogSpecs)) return catalogSpecs;
  return Object.values(catalogSpecs ?? {});
};

export function parsePdText(pdText) {
  // Un .pd puede traer CRLF o CR suelto como separador: sin normalizarlo, las sentencias no
  // se cortan, el patch entero queda en una linea y no sale ningun objeto.
  const statements = String(pdText ?? '').replace(/\r\n?/g, '\n').split(/;\s*(?:\n|$)/);
  const objects = [];
  const connects = [];
  const comments = [];
  let depth = 0;

  for (const raw of statements) {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    const tok = line.split(' ');
    if (tok[0] === '#N' && tok[1] === 'canvas') { depth++; continue; }
    if (tok[0] === '#X' && tok[1] === 'restore') { depth = Math.max(0, depth - 1); continue; }
    if (depth > 1) continue;
    if (tok[0] === '#X' && tok[1] === 'obj' && tok.length >= 5) {
      objects.push({ index: objects.length, x: Number(tok[2]) || 0, y: Number(tok[3]) || 0, type: tok[4], args: tok.slice(5) });
    } else if (tok[0] === '#X' && tok[1] === 'connect' && tok.length >= 6) {
      connects.push({ srcObj: Number(tok[2]), srcOut: Number(tok[3]), dstObj: Number(tok[4]), dstIn: Number(tok[5]) });
    } else if (tok[0] === '#X' && tok[1] === 'text' && tok.length >= 5) {
      comments.push(tok.slice(4).join(' '));
    }
  }
  return { objects, connects, notes: comments.join('\n').trim() };
}

const resolvePdPort = (entry, dir, idx) => {
  const explicit = PD_PORTS[entry.spec.id]?.[dir]?.[idx];
  if (explicit) return explicit;
  const list = (entry.spec.ports ?? []).filter((p) => p.direction === dir);
  return list[idx]?.id;
};

export function importPdToAbdmod(pdText, catalogSpecs) {
  const parsed = parsePdText(pdText);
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
  const warnings = [];

  for (const obj of parsed.objects) {
    const spec = byId.get(PD_ALIASES[obj.type]) || byPdObj.get(obj.type);
    if (!spec) {
      unsupportedObjects.push({ name: obj.type, type: obj.type });
      warnings.push(`objeto Pd no soportado: ${obj.type}`);
      continue;
    }
    let n = 1;
    let instanceId = `${spec.id}_${n}`;
    while (used.has(instanceId)) { n++; instanceId = `${spec.id}_${n}`; }
    used.add(instanceId);
    byPdIdx.set(obj.index, { instanceId, spec, obj });
    modules.push({
      instanceId,
      moduleId: spec.id,
      row: Math.max(0, Math.floor(obj.y / 90)),
      hpPos: Math.max(0, Math.round(obj.x / 24)),
      params: {},
    });
  }

  const cables = [];
  for (const conn of parsed.connects) {
    const source = byPdIdx.get(conn.srcObj);
    const target = byPdIdx.get(conn.dstObj);
    if (!source || !target) continue;
    const fromPort = resolvePdPort(source, 'out', conn.srcOut);
    const toPort = resolvePdPort(target, 'in', conn.dstIn);
    if (!fromPort || !toPort) {
      warnings.push(`cable Pd sin puerto equivalente: ${source.obj.type}[${conn.srcOut}] -> ${target.obj.type}[${conn.dstIn}]`);
      continue;
    }
    cables.push({
      id: `c${String(cables.length + 1).padStart(2, '0')}`,
      from: { instance: source.instanceId, port: fromPort },
      to: { instance: target.instanceId, port: toPort },
    });
  }

  const patch = serializeAbdmod({
    metadata: { name: 'Imported Pure Data Patch', notes: parsed.notes },
    engine: { polyphonyVoices: 1 },
    modules,
    cables,
  });
  return { patch, mappedCount: modules.length, unsupportedObjects, warnings, parsed };
}
