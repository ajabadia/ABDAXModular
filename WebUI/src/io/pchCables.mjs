// Resuelve cada fila de [CableDump] usando los flags que guarda el propio fichero. El editor
// escribe los siete campos como color, modulo y conector DESTINO, flag de salida del destino,
// modulo y conector ORIGEN y flag de salida del origen (PchFileIO::writeCableDump de Animatek
// NME); hay ficheros antiguos que los guardan en el otro orden, y por eso los flags mandan y la
// posicion solo se usa como respaldo. Un origen con flag 0 es una cadena entrada-entrada del G1:
// se conecta a la segunda entrada la misma fuente que ya alimenta la primera.

const idOf = (end) => `${end.instance}.${end.port}`;

export function wireCables(rows, endpoint) {
  const cables = [];
  const omitted = [];
  const usedInputs = new Set();
  const feed = new Map();
  const pending = [];
  let count = 0;

  const add = (src, dst) => {
    const inKey = idOf(dst);
    if (usedInputs.has(inKey)) return false;
    usedInputs.add(inKey);
    feed.set(inKey, src);
    cables.push({
      id: `pch_c_${++count}`,
      from: { instance: src.instance, port: src.port },
      to: { instance: dst.instance, port: dst.port },
      normalled: false,
    });
    return true;
  };
  const mark = (c, reason) => omitted.push({ cable: c, reason });

  // Los dos extremos de la fila: `first` es el que va delante en el texto.
  const ends = (c) => ({
    first: { area: c.area, mod: c.srcMod, pin: c.srcPin },
    second: { area: c.area, mod: c.dstMod, pin: c.dstPin },
  });

  const direct = (c, srcEnd, dstEnd) => {
    const src = endpoint(srcEnd, 'out');
    const dst = endpoint(dstEnd, 'in');
    if (!src || !dst) { mark(c, 'conector G1 sin equivalente'); return; }
    if (!add(src, dst)) mark(c, 'entrada ocupada');
  };

  for (const c of rows) {
    const { first, second } = ends(c);
    const firstIsOut = c.srcType === 1;
    const secondIsOut = c.dstType === 1;
    if (firstIsOut !== secondIsOut) {
      // Fila normal: el flag 1 marca el extremo que entrega la senal.
      if (firstIsOut) direct(c, first, second);
      else direct(c, second, first);
      continue;
    }
    if (!firstIsOut) {
      // Cadena entrada-entrada: las dos son entradas y se resuelven cuando una ya tiene fuente.
      const firstIn = endpoint(first, 'in');
      const secondIn = endpoint(second, 'in');
      if (firstIn && secondIn) { pending.push([firstIn, secondIn, c]); continue; }
      // Si un extremo no existe como entrada, se intenta la orientacion contraria.
      const asOut = endpoint(second, 'out');
      const asDst = endpoint(first, 'in');
      if (asOut && asDst) { if (!add(asOut, asDst)) mark(c, 'entrada ocupada'); continue; }
      mark(c, 'conector G1 sin equivalente');
      continue;
    }
    // Fila con dos salidas: datos incoherentes, se cae al tanteo por conectores.
    const aOut = endpoint(first, 'out');
    const bIn = endpoint(second, 'in');
    if (aOut && bIn) { if (!add(aOut, bIn)) mark(c, 'entrada ocupada'); continue; }
    const bOut = endpoint(second, 'out');
    const aIn = endpoint(first, 'in');
    if (bOut && aIn) { if (!add(bOut, aIn)) mark(c, 'entrada ocupada'); continue; }
    mark(c, 'conector G1 sin equivalente');
  }

  const done = new Set();
  for (let pass = 0; pass <= pending.length && done.size < pending.length; pass++) {
    for (const [firstIn, secondIn, c] of pending) {
      if (done.has(c)) continue;
      const fedFirst = feed.get(idOf(firstIn));
      const fedSecond = feed.get(idOf(secondIn));
      const src = fedFirst ?? fedSecond;
      if (!src) continue;
      const dst = fedFirst ? secondIn : firstIn;
      if (usedInputs.has(idOf(dst))) { mark(c, 'entrada ocupada'); done.add(c); continue; }
      add(src, dst);
      done.add(c);
    }
  }
  for (const [, , c] of pending) if (!done.has(c)) mark(c, 'cadena entrada-entrada sin fuente');

  return { cables, omitted };
}
