// Parser XML simple de objetos Ksoloti/Axoloti (.axo) sin dependencias externas.
function parseTextNode(text) {
  if (text == null) return '';
  return String(text).trim();
}

function parseSingleNode(line) {
  const trimmed = line.trim();
  const m = trimmed.match(/^<([^\s>]+)\s+(.*?)\s*\/?>$/);
  if (!m) return null;
  const tag = m[1];
  const attrPart = m[2];
  const attrs = {};
  let searchFrom = 0;
  while (searchFrom < attrPart.length) {
    const nameMatch = attrPart.slice(searchFrom).match(/^([a-zA-Z_][a-zA-Z0-9_\-.]*)\s*=\s*/);
    if (!nameMatch) break;
    searchFrom += nameMatch[0].length;
    const quote = attrPart[searchFrom];
    if (quote !== '"' && quote !== "'") break;
    const after1 = searchFrom + 1;
    const qCode = quote.charCodeAt(0);
    let closing = -1;
    for (let ci = after1; ci < attrPart.length; ci++) {
      if (attrPart.charCodeAt(ci) === qCode) { closing = ci; break; }
    }
    if (closing === -1) break;
    attrs[nameMatch[1]] = attrPart.slice(searchFrom + 1, closing);
    searchFrom = closing + 1;
  }
  return { tag, attrs };
}

function childrenOf(lines, startLine, endLine) {
  const result = [];
  for (let index = startLine; index < endLine; index++) {
    const line = lines[index];
    if (!line.trim().startsWith('<')) continue;
    const node = parseSingleNode(line);
    if (node) result.push(node);
  }
  return result;
}

export function parseAxo(raw, libKey) {
  // Las bibliotecas externas llegan con CR suelto (Mac clasico) o CRLF: sin normalizar, todo el
  // bloque queda en una sola linea, ninguna coincide con el patron de nodo y el parser devuelve null.
  const text = String(raw ?? '').replace(/\r\n?/g, '\n');
  // `<objdefs appVersion="1.0.12">` es valido: buscar el tag con atributos.
  const openTag = text.indexOf('<objdefs');
  if (openTag === -1) return null;
  const defStart = text.indexOf('>', openTag);
  if (defStart === -1) return null;
  const defEnd = text.indexOf('</objdefs>', defStart);
  if (defEnd === -1) return null;

  const defBlock = text.slice(defStart, defEnd + 11);
  const lineSep = String.fromCharCode(10);
  const lines = defBlock.split(lineSep)
    .map((l) => (l.endsWith(lineSep) && l.length > 1 ? l.slice(0, -1) : l))
    .filter((l) => l !== '');

  const results = [];
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i] ? lines[i].trim() : '';
    if (!trimmed.startsWith('<obj.normal')) { i++; continue; }

    const objLine = parseSingleNode(lines[i]);
    if (!objLine || !objLine.attrs.id) { i++; continue; }
    const id = objLine.attrs.id;

    const closeIndex = lines.findIndex((l, idx) => idx > i && l.trim() === '</obj.normal>');
    const objBodyEnd = Math.min((closeIndex === -1 ? lines.length : closeIndex) + 1, lines.length);

    let description = '';
    for (let k = i; k < objBodyEnd; k++) {
      const t = lines[k] ? lines[k].trim() : '';
      if (t === '<sDescription/>') { description = ''; break; }
      if (t.startsWith('<sDescription')) {
        const node = parseSingleNode(lines[k]);
        if (node?.attrs?.description) description = parseTextNode(node.attrs.description);
        break;
      }
    }

    const inlets = [], outlets = [], params = [], attribs = [];
    for (let k = i; k < objBodyEnd; k++) {
      const tt = (lines[k] ?? '').trim();
      if (!tt.startsWith('<inlets') && !tt.startsWith('<outlets') && !tt.startsWith('<params') && !tt.startsWith('<attribs')) continue;
      const gtPos = tt.indexOf('>');
      if (gtPos < 0) continue;
      const head = tt.slice(1, gtPos);
      const selfClosing = head.trimEnd().endsWith('/');
      const tagPlain = head.replace(/\/\s*$/, '').trim().split(/\s+/)[0];
      if (!tagPlain) continue;
      // <inlets/> o <outlets/> vacios: la seccion no tiene hijos y no debe
      // consumir las secciones siguientes del mismo objeto.
      if (selfClosing) continue;
      const closeName = `</${tagPlain}>`;
      let closeIndex2 = lines.findIndex((l, idx) => idx > k && l.trim() === closeName);
      if (closeIndex2 < 0) {
        closeIndex2 = lines.findIndex((l, idx) => idx > k && l.trim().startsWith(closeName));
        if (closeIndex2 < 0) closeIndex2 = lines.length;
      }

      for (const node of childrenOf(lines, k + 1, closeIndex2)) {
        const entry = { tag: node.tag, name: node.attrs.name };
        if (tagPlain === 'inlets' || tagPlain === 'outlets') {
          entry.description = parseTextNode(node.attrs?.description);
          (tagPlain === 'inlets' ? inlets : outlets).push(entry);
        } else if (tagPlain === 'params') {
          params.push({ tag: node.tag, name: node.attrs?.name });
        } else if (tagPlain === 'attribs') {
          attribs.push({ tag: node.tag, name: node.attrs?.name });
        }
      }
      k = closeIndex2;
    }

    results.push({ library: libKey, id, description, inlets, outlets, params, attribs });
    i = objBodyEnd + 1;
  }

  return results.length ? results : null;
}
