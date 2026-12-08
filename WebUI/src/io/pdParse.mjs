// Parser de .pd que aplana subpatches. Cada canvas numera sus gobjs por separado (como Pd),
// los #X connect se traducen a indices globales y los puentes inlet/outlet se contraen:
// lo que entra por el inlet k de un subpatch se une a lo que sale de su k-esimo inlet, y
// lo que llega a su k-esimo outlet se une a lo que sale del subpatch. Los nombres de bus
// quedan literales, de modo que $0 empareja entre canvas del mismo fichero.

const CANVAS_BOXES = new Set(['msg', 'floatatom', 'symbolatom', 'listbox']);
const INLETS = new Set(['inlet', 'inlet~']);
const OUTLETS = new Set(['outlet', 'outlet~']);

export function parsePdText(pdText) {
  const statements = String(pdText ?? '').replace(/\r\n?/g, '\n').split(/;\s*(?:\n|$)/);
  const canvases = [];
  const objects = [];
  const subpatches = new Map();
  const raw = [];
  const comments = [];
  const stack = [];
  let nextNode = 0;

  const newCanvas = (parent) => {
    const canvas = { id: canvases.length, parent, slots: [], inlets: [], outlets: [] };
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
      const child = newCanvas(parent.id);
      const node = nextNode++;
      parent.slots.push(node);
      subpatches.set(node, child.id);
      stack.push(child);
      continue;
    }
    if (tok[0] === '#X' && tok[1] === 'restore') {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const canvas = stack[stack.length - 1];
    if (!canvas || tok[0] !== '#X') continue;
    const kind = tok[1];
    if (kind === 'obj' && tok.length >= 5) {
      const obj = { index: nextNode++, canvas: canvas.id, x: Number(tok[2]) || 0, y: Number(tok[3]) || 0, type: tok[4], args: tok.slice(5) };
      objects.push(obj);
      canvas.slots.push(obj.index);
      if (INLETS.has(obj.type)) canvas.inlets.push(obj.index);
      else if (OUTLETS.has(obj.type)) canvas.outlets.push(obj.index);
    } else if (kind === 'connect' && tok.length >= 6) {
      raw.push({ canvas: canvas.id, srcObj: Number(tok[2]), srcOut: Number(tok[3]), dstObj: Number(tok[4]), dstIn: Number(tok[5]) });
    } else if (kind === 'text' || CANVAS_BOXES.has(kind)) {
      if (kind === 'text' && tok.length >= 5 && canvas.parent === null) comments.push(tok.slice(4).join(' '));
      canvas.slots.push(null);
    }
  }

  const at = (canvasId, slot) => canvases[canvasId]?.slots[slot] ?? null;
  const edges = [];
  for (const c of raw) {
    const srcObj = at(c.canvas, c.srcObj);
    const dstObj = at(c.canvas, c.dstObj);
    if (srcObj == null || dstObj == null) continue;
    edges.push({ srcObj, srcOut: c.srcOut, dstObj, dstIn: c.dstIn });
  }

  // El objeto subpatch no es un modulo: sus puertos son los inlet/outlet del canvas hijo.
  const bridged = [];
  for (const edge of edges) {
    let { srcObj, srcOut, dstObj, dstIn } = edge;
    if (subpatches.has(srcObj)) {
      const node = canvases[subpatches.get(srcObj)]?.outlets[srcOut];
      if (node == null) continue;
      srcObj = node;
      srcOut = 0;
    }
    if (subpatches.has(dstObj)) {
      const node = canvases[subpatches.get(dstObj)]?.inlets[dstIn];
      if (node == null) continue;
      dstObj = node;
      dstIn = 0;
    }
    bridged.push({ srcObj, srcOut, dstObj, dstIn });
  }

  // Contraccion: cada inlet/outlet se elimina uniendo sus entradas con sus salidas.
  const bridges = new Set(objects.filter((o) => INLETS.has(o.type) || OUTLETS.has(o.type)).map((o) => o.index));
  let live = bridged;
  for (const bridge of bridges) {
    const incoming = live.filter((e) => e.dstObj === bridge);
    const outgoing = live.filter((e) => e.srcObj === bridge);
    if (incoming.length === 0 && outgoing.length === 0) continue;
    const composed = [];
    for (const i of incoming) for (const o of outgoing) composed.push({ srcObj: i.srcObj, srcOut: i.srcOut, dstObj: o.dstObj, dstIn: o.dstIn });
    live = live.filter((e) => e.srcObj !== bridge && e.dstObj !== bridge).concat(composed);
  }

  const seen = new Set();
  const connects = live.filter((e) => {
    const key = `${e.srcObj}:${e.srcOut}>${e.dstObj}:${e.dstIn}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { objects, connects, notes: comments.join('\n').trim() };
}
