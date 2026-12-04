// Helpers del importador .axp: parser XML, kernels y parseo de patch.

export function parseNodeAttrs(tagOpen) {
  const trimmed = tagOpen.trim();
  const m = trimmed.match(/^<([^\s>]+)\s(.*?)\s*\/?>$/);
  if (!m) return null;
  const attrs = {};
  let searchFrom = 0;
  const body = m[2];
  while (searchFrom < body.length) {
    const nameMatch = body.slice(searchFrom).match(/^([a-zA-Z_][a-zA-Z0-9_\-]*)\s*=\s*/);
    if (!nameMatch) break;
    searchFrom += nameMatch[0].length;
    const quote = body[searchFrom];
    if (quote !== '"' && quote !== "'") break;
    const afterQuote = searchFrom + 1;
    let close = -1;
    for (let ci = afterQuote; ci < body.length; ci++) {
      if (body.charCodeAt(ci) === quote.charCodeAt(0)) { close = ci; break; }
    }
    if (close === -1) break;
    attrs[nameMatch[1]] = body.slice(afterQuote, close);
    searchFrom = close + 1;
  }
  return { tag: m[1], attrs };
}

export function splitLines(text) {
  let out = text.split('\n');
  for (let i = 0; i < out.length; i++) {
    if (out[i].endsWith('\n')) out[i] = out[i].slice(0, -1);
  }
  return out.filter(l => l !== '');
}

export function reconstructName(name, idx) {
  return name + (idx > 0 ? String(idx) : '');
}

export const KERNEL_MAP = new Map([
  ['osc/sine', 'osc_sine'], ['keyb/in', 'keyb_in'],
  ['audio/out stereo', 'audio_out_stereo'], ['midi/in/keyb', 'midi_in_keyb'],
  ['midi/in/ct', 'midi_in_ct'], ['midi/in/cc', 'midi_in_cc'],
  ['audio/in stereo', 'audio_in_stereo'], ['audio/in left', 'audio_in_left'],
  ['audio/in right', 'audio_in_right'], ['audio/out left', 'audio_out_left'],
  ['audio/out right', 'audio_out_right'],
]);

export function resolveModuleId(axpType, moduleIndex) {
  if (moduleIndex.has(axpType)) return axpType;          // id exacto en catalogo
  if (KERNEL_MAP.has(axpType)) return KERNEL_MAP.get(axpType); // kernel stock
  return null;
}

export function parseAxp(raw, moduleIndex) {
  const lines = splitLines(raw);
  let patchStart = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith('<patch-1.0')) { patchStart = i; break; }
  }
  if (patchStart === -1) throw new Error('no se encontro <patch-1.0');
  const objects = [];
  const paramMap = new Map();
  let i = patchStart + 1;
  while (i < lines.length) {
    const cur = lines[i];
    if (cur.trim().startsWith('</patch-1.0>')) break;
    if (cur.trim().startsWith('<nets>')) break;
    if (!cur.trim().startsWith('<obj ')) { i++; continue; }

    const node = parseNodeAttrs(cur);
    if (!node) { i++; continue; }

    const obj = {
      type: node.attrs.type,
      name: node.attrs.name || 'obj',
      sha: node.attrs.sha || null,
      attrs: node.attrs,
      params: [],
    };
    let pi = i + 1;
    while (pi < lines.length) {
      const pl = lines[pi];
      if (pl.trim().startsWith('</obj>')) { pi++; break; }
      if (pl.trim().startsWith('<params>')) {
        let pj = pi + 1;
        while (pj < lines.length) {
          const ps = lines[pj];
          if (ps.trim().startsWith('</params>')) { pj++; break; }
          if (ps.trim().startsWith('<')) {
            const pnode = parseNodeAttrs(ps);
            if (pnode && pnode.tag?.startsWith('frac32') && pnode.attrs.name) {
              const name = pnode.attrs.name;
              let value = 0;
              const vmatch = ps.match(/value=["']([^"']*)["']/);
              if (vmatch) value = Number(vmatch[1]);
              else {
                const bmatch = ps.match(/<DefaultValue v=["']([^"']*)["']/);
                if (bmatch) value = Number(bmatch[1]);
              }
              obj.params.push({ name, value, raw: ps });
              if (name) paramMap.set(obj.name + ':' + name, { name, value, raw: ps });
            }
          }
          pj++;
        }
        pi = pj;
      } else if (pl.trim().startsWith('<attribs>')) {
        let aj = pi + 1;
        while (aj < lines.length) {
          if (lines[aj].trim().startsWith('</attribs>')) break;
          aj++;
        }
        pi = aj;
      }
      pi++;
    }

    let baseName = obj.name;
    let tries = 0;
    while (objects.some(o => o.name === baseName) && tries < 100) {
      baseName = reconstructName(obj.name, ++tries);
    }
    obj.name = baseName;
    objects.push(obj);
    i++;
  }

  const netsStart = lines.findIndex((l, i) => i > patchStart && l.trim().startsWith('<nets>'));
  const netsEnd = netsStart === -1 ? -1 : lines.findIndex((l, i) => i > netsStart && l.trim().startsWith('</nets>'));
  if (netsStart === -1 || netsEnd === -1) throw new Error('formato de patch sin <nets>/</nets>');
  const wires = [];
  let curSource = null;
  for (let j = netsStart + 1; j < netsEnd; j++) {
    const ln = lines[j];
    if (ln.trim().startsWith('</net>')) { curSource = null; continue; }
    if (!ln.trim().startsWith('<source ') && !ln.trim().startsWith('<dest ')) continue;
    const n = parseNodeAttrs(ln);
    if (!n) continue;
    if (n.tag === 'source') {
      curSource = { obj: n.attrs.obj || '?', port: n.attrs.outlet || '?' };
    } else if (n.tag === 'dest') {
      if (curSource) {
        wires.push({ sourceObj: curSource.obj, sourcePort: curSource.port, destObj: n.attrs.obj || '?', destPort: n.attrs.inlet || '?' });
        curSource = null;
      }
    } else if (n.tag === 'net') {
      curSource = null;
    } else {
      console.log('nets line unknown tag', n.tag, ln);
    }
  }
  const modules = [];
  const unsupportedObjects = [];
  const usedNames = new Set();
  for (const obj of objects) {
    const moduleId = resolveModuleId(obj.type, moduleIndex);
    if (moduleId) {
      let name = obj.name;
      let k = 1;
      while (usedNames.has(name)) { name = obj.name + (k > 0 ? String(k) : ''); k++; }
      usedNames.add(name);
      const spec = moduleIndex.get(moduleId);
      let mappedParams;
      if (spec && spec.params) {
        mappedParams = Object.keys(spec.params)
          .map(p => {
            const raw = obj.params.find(rp => rp.name === p);
            return raw ? { name: p, value: raw.value, paramId: p } : null;
          })
          .filter(Boolean);
      } else {
        mappedParams = obj.params.map(p => ({ name: p.name, value: p.value, paramId: null }));
      }
      modules.push({
        name,
        axpType: obj.type,
        moduleId,
        params: mappedParams,
        pos: { x: Number(obj.attrs.x) || 0, y: Number(obj.attrs.y) || 0 },
      });
    } else {
      unsupportedObjects.push({ type: obj.type, name: obj.name, sha: obj.sha });
    }
  }

  return {
    metadata: { source: 'axp spike import', schemaVersion: '1.0' },
    modules,
    wires,
    unsupportedObjects,
  };
}
