// Parser base de .pd: solo el canvas raiz y los objetos visibles de primer nivel.
// Los subpatches quedan fuera; `parsePdTextFlattened` los incorpora cuando el MVP lo permite.
// Las cajas (comentarios, msg/atomos y subpatches) tambien ocupan indice en Pd, aunque no
// se conviertan en objetos: los #X connect se resuelven contra esos slots, no contra objects.

const CANVAS_BOXES = new Set(['msg', 'floatatom', 'symbolatom', 'listbox']);
// Pd separa el nombre de la clase de una coma pegada (`rev2~, f 27`): la coma es un
// argumento mas, no parte del nombre. Sin limpiarla, el objeto parece desconocido.
export const pdObjectName = (word) => String(word ?? '').replace(/,+$/, '');

// Pd guarda el ancho de caja detras de una coma (`rzero~ 0.9, f 12`, `bob~, f 7`), con dos
// numeros como maximo. Eso no es un argumento del objeto: si se cuela, un ancho de 14 se lee
// como coeficiente. Se corta en la ultima coma que abre una cola `f <numeros>`.
export const pdObjectArgs = (args) => {
  for (let i = args.length - 2; i >= 0; i -= 1) {
    if (!args[i].endsWith(',') || args[i + 1] !== 'f') continue;
    if (!args.slice(i + 2).every((t) => /^\d+(\.\d+)?$/.test(t))) return args;
    const kept = args.slice(0, i + 1);
    kept[i] = kept[i].slice(0, -1);
    return kept;
  }
  return args;
};

export function parsePdText(pdText) {
  // Un .pd puede traer CRLF o CR suelto como separador: sin normalizarlo, las sentencias no
  // se cortan, el patch entero queda en una linea y no sale ningun objeto.
  const statements = String(pdText ?? '').replace(/\r\n?/g, '\n').split(/;\s*(?:\n|$)/);
  const objects = [];
  const slots = [];
  const rawConnects = [];
  const comments = [];
  let depth = 0;

  for (const raw of statements) {
    const line = raw.trim().replace(/\s+/g, ' ');
    if (!line) continue;
    const tok = line.split(' ');
    if (tok[0] === '#N' && tok[1] === 'canvas') {
      if (depth === 0) { depth = 1; slots.length = 0; continue; }
      if (depth === 1) slots.push(null);
      depth += 1;
      continue;
    }
    if (tok[0] === '#X' && tok[1] === 'restore') { depth = Math.max(0, depth - 1); continue; }
    if (depth > 1) continue;
    if (!tok[0] || tok[0] !== '#X') continue;
    if (tok[1] === 'obj' && tok.length >= 5) {
      // Si la coma va pegada al nombre no quedan argumentos: todo lo que sigue es el ancho de caja.
      const args = tok[4].endsWith(',') ? [] : pdObjectArgs(tok.slice(5));
      const obj = { index: objects.length, x: Number(tok[2]) || 0, y: Number(tok[3]) || 0, type: pdObjectName(tok[4]), args };
      objects.push(obj);
      slots.push(obj);
    } else if (tok[1] === 'connect' && tok.length >= 6) {
      rawConnects.push({ srcSlot: Number(tok[2]), srcOut: Number(tok[3]), dstSlot: Number(tok[4]), dstIn: Number(tok[5]) });
    } else if (tok[1] === 'text' || CANVAS_BOXES.has(tok[1])) {
      slots.push(null);
      if (tok[1] === 'text' && tok.length >= 5) comments.push(tok.slice(4).join(' '));
    }
  }

  const connects = [];
  for (const c of rawConnects) {
    const src = slots[c.srcSlot];
    const dst = slots[c.dstSlot];
    if (!src || !dst) continue;
    connects.push({ srcObj: src.index, srcOut: c.srcOut, dstObj: dst.index, dstIn: c.dstIn });
  }
  return { objects, connects, notes: comments.join('\n').trim() };
}
