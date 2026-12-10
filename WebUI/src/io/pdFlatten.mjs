// Aplanado de subpatches: incorpora canvases silenciosos y tambien subpatches conectados al padre
// cuando sus puertos de frontera (`inlet`/`inlet~`/`outlet`/`outlet~`) cubren los cables del padre.
// `flattenGaps` detalla los subpatches que quedan fuera por un ancestro conectado o sin frontera valida.
// Devuelve el mismo contrato que `parsePdText` mas `flattened`, `flattenSkipped` y `flattenGaps`.

import { pdObjectArgs, pdObjectName } from './pdParse.mjs';

const CANVAS_BOXES = new Set(['msg', 'floatatom', 'symbolatom', 'listbox']);
const BOUNDARY_IN = new Set(['inlet', 'inlet~']);
const BOUNDARY_OUT = new Set(['outlet', 'outlet~']);
const byBoundaryOrder = (a, b) => (a.x - b.x) || (a.index - b.index);

export function parsePdTextFlattened(pdText) {
  const statements = String(pdText ?? '').replace(/\r\n?/g, '\n').split(/;\s*(?:\n|$)/);
  const canvases = [];
  const raw = [];
  const comments = [];
  const stack = [];

  const newCanvas = (parent, name = '') => {
    const canvas = { id: canvases.length, parent, name, offsetX: 0, offsetY: 0, slots: [], objects: [] };
    canvases.push(canvas);
    return canvas;
  };

  for (const text of statements) {
    const line = text.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    const tok = line.split(' ');
    if (tok[0] === '#N' && tok[1] === 'canvas') {
      if (stack.length === 0) { stack.push(newCanvas(null)); continue; }
      const parent = stack[stack.length - 1];
      const child = newCanvas(parent.id, tok[6] ?? '');
      parent.slots.push({ kind: 'sub', id: child.id });
      stack.push(child);
      continue;
    }
    if (tok[0] === '#X' && tok[1] === 'restore') {
      if (stack.length > 1) {
        const child = stack[stack.length - 1];
        child.offsetX = Number(tok[2]) || 0;
        child.offsetY = Number(tok[3]) || 0;
        stack.pop();
      }
      continue;
    }
    const canvas = stack[stack.length - 1];
    if (!canvas || tok[0] !== '#X') continue;
    const kind = tok[1];
    if (kind === 'obj' && tok.length >= 5) {
      const obj = { index: canvas.objects.length, x: Number(tok[2]) || 0, y: Number(tok[3]) || 0, type: pdObjectName(tok[4]), args: tok[4].endsWith(',') ? [] : pdObjectArgs(tok.slice(5)) };
      canvas.objects.push(obj);
      canvas.slots.push({ kind: 'obj', obj });
    } else if (kind === 'connect' && tok.length >= 6) {
      raw.push({ canvas: canvas.id, srcSlot: Number(tok[2]), srcOut: Number(tok[3]), dstSlot: Number(tok[4]), dstIn: Number(tok[5]) });
    } else if (kind === 'text' || CANVAS_BOXES.has(kind)) {
      canvas.slots.push(null);
      if (kind === 'text' && tok.length >= 5 && canvas.parent === null) comments.push(tok.slice(4).join(' '));
    }
  }

  // La posicion de un subpatch en el padre es el `#X restore`; acumularla evita
  // que los objetos internos se coloquen encima de los del canvas raiz.
  for (const canvas of canvases) {
    const parent = canvas.parent === null ? null : canvases[canvas.parent];
    canvas.originX = (parent?.originX ?? 0) + canvas.offsetX;
    canvas.originY = (parent?.originY ?? 0) + canvas.offsetY;
  }

  // Un canvas esta conectado al padre si alguna conexion del padre usa su nodo de subpatch.
  const parentConnected = new Set();
  const parentMaxIn = new Map();
  const parentMaxOut = new Map();
  for (const c of raw) {
    const srcEntry = canvases[c.canvas]?.slots[c.srcSlot];
    if (srcEntry?.kind === 'sub') {
      parentConnected.add(srcEntry.id);
      parentMaxOut.set(srcEntry.id, Math.max(parentMaxOut.get(srcEntry.id) ?? -1, c.srcOut));
    }
    const dstEntry = canvases[c.canvas]?.slots[c.dstSlot];
    if (dstEntry?.kind === 'sub') {
      parentConnected.add(dstEntry.id);
      parentMaxIn.set(dstEntry.id, Math.max(parentMaxIn.get(dstEntry.id) ?? -1, c.dstIn));
    }
  }

  for (const canvas of canvases) {
    canvas.inlets = canvas.objects.filter((o) => BOUNDARY_IN.has(o.type)).sort(byBoundaryOrder);
    canvas.outlets = canvas.objects.filter((o) => BOUNDARY_OUT.has(o.type)).sort(byBoundaryOrder);
  }

  const objects = [];
  const included = new Map();
  const eligibleIds = new Set();
  const bridgedIds = new Set();
  let flattened = 0;
  const flattenSkipped = { skippedConnected: 0, skippedEmpty: 0, skippedOrphan: 0 };
  const flattenGaps = [];
  for (const canvas of canvases) {
    const isSub = canvas.parent !== null;
    const isConn = isSub && parentConnected.has(canvas.id);
    const hasBoundaryMatch = isConn && canvas.objects.length > 0
      && (canvas.inlets.length + canvas.outlets.length > 0)
      && (parentMaxIn.get(canvas.id) ?? -1) < canvas.inlets.length
      && (parentMaxOut.get(canvas.id) ?? -1) < canvas.outlets.length;
    const eligible = !isSub || !isConn || hasBoundaryMatch;
    if (eligible) eligibleIds.add(canvas.id);
    const parent = isSub ? canvases[canvas.parent] : null;
    const ancestorOk = !isSub || parent?.parent === null
      || (eligibleIds.has(canvas.parent) && (parent.objects.length === 0 || included.has(canvas.parent)));
    const flatten = isSub && eligible && ancestorOk && canvas.objects.length > 0;
    if (isSub && !flatten) {
      if (isConn && !hasBoundaryMatch) flattenSkipped.skippedConnected += 1;
      else if (canvas.objects.length === 0) flattenSkipped.skippedEmpty += 1;
      else {
        flattenSkipped.skippedOrphan += 1;
        flattenGaps.push({
          canvas: canvas.name || `#${canvas.id}`, objects: canvas.objects.length,
          inlets: canvas.inlets.length, outlets: canvas.outlets.length,
        });
      }
    }
    if (!flatten && isSub) continue;
    if (flatten) {
      flattened += 1;
      if (isConn) bridgedIds.add(canvas.id);
    }
    const map = canvas.slots.map((slot) => {
      if (slot?.kind === 'sub') return { sub: slot.id };
      if (slot?.kind !== 'obj') return null;
      if (bridgedIds.has(canvas.id) && (BOUNDARY_IN.has(slot.obj.type) || BOUNDARY_OUT.has(slot.obj.type))) {
        return { boundary: `${canvas.id}:${slot.obj.index}` };
      }
      const obj = { ...slot.obj, index: objects.length, x: slot.obj.x + (canvas.originX ?? 0), y: slot.obj.y + (canvas.originY ?? 0) };
      objects.push(obj);
      return { real: obj.index };
    });
    included.set(canvas.id, map);
  }

  const realEdges = [];
  const bridgeEdges = new Map();
  const pushBridge = (fromKey, target) => {
    const list = bridgeEdges.get(fromKey) ?? [];
    list.push(target);
    bridgeEdges.set(fromKey, list);
  };
  const resolveSrc = (canvasId, slot, outIdx) => {
    const ref = included.get(canvasId)?.[slot];
    if (!ref) return null;
    if (ref.real != null) return { real: ref.real, port: outIdx };
    if (ref.boundary) return { bridge: ref.boundary };
    if (ref.sub != null && bridgedIds.has(ref.sub)) {
      const outletObj = canvases[ref.sub]?.outlets[outIdx];
      return outletObj ? { bridge: `${ref.sub}:${outletObj.index}` } : null;
    }
    return null;
  };
  const resolveDst = (canvasId, slot, inIdx) => {
    const ref = included.get(canvasId)?.[slot];
    if (!ref) return null;
    if (ref.real != null) return { real: ref.real, port: inIdx };
    if (ref.boundary) return { bridge: ref.boundary };
    if (ref.sub != null && bridgedIds.has(ref.sub)) {
      const inletObj = canvases[ref.sub]?.inlets[inIdx];
      return inletObj ? { bridge: `${ref.sub}:${inletObj.index}` } : null;
    }
    return null;
  };

  for (const c of raw) {
    if (!included.has(c.canvas)) continue;
    const src = resolveSrc(c.canvas, c.srcSlot, c.srcOut);
    const dst = resolveDst(c.canvas, c.dstSlot, c.dstIn);
    if (!src || !dst) continue;
    if (src.real != null && dst.real != null) realEdges.push({ srcObj: src.real, srcOut: src.port, dstObj: dst.real, dstIn: dst.port });
    else if (src.real != null && dst.bridge) realEdges.push({ srcObj: src.real, srcOut: src.port, bridge: dst.bridge });
    else if (src.bridge) pushBridge(src.bridge, dst);
  }

  const connects = [];
  for (const edge of realEdges) {
    if (!edge.bridge) { connects.push(edge); continue; }
    const queue = [edge.bridge];
    const seen = new Set(queue);
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const next of bridgeEdges.get(cur) ?? []) {
        if (next.real != null) {
          connects.push({ srcObj: edge.srcObj, srcOut: edge.srcOut, dstObj: next.real, dstIn: next.port });
        } else if (next.bridge && !seen.has(next.bridge)) {
          seen.add(next.bridge);
          queue.push(next.bridge);
        }
      }
    }
  }
  return { objects, connects, notes: comments.join('\n').trim(), flattened, flattenSkipped, flattenGaps };
}
