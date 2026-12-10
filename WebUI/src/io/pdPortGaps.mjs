// Clasificacion de los conectores Pd que no llegan al rack. Vive aparte de pdTables para que esa
// tabla (alias y puertos) quepa en el limite de 200 lineas.

// Puertos que Pd tiene y ningun modulo del catalogo representa: canales 9+ de audio,
// canal derecho de readsf~, salida de `vcf~` (ya va por PD_MULTI_OUT) y canales 3-4 de rev2~/rev3~.
const MISSING_OUTLET = { 'readsf~': [1], 'rev2~': [2, 3], 'rev3~': [2, 3] };
// Inlets de control (mensaje): Pd los usa para ajustar el objeto y ningun modulo tiene ese puerto.
const CONTROL_INLET = { metro: [1], vu: [1], 'slop~': [1, 2, 3, 4], 'clip~': [1, 2] };
const GAP_TEXT = { port: 'cable Pd sin puerto equivalente', multichannel: 'cable Pd multicanal sin equivalente', noOutlet: 'cable Pd sin salida equivalente', controlInlet: 'cable Pd de inlet de control sin equivalente' };

/** True si el inlet es de control: no se busca puerto, aunque la tabla mapee ese indice. */
export const pdControlInlet = (type, dir, index) => dir === 'in' && (CONTROL_INLET[type] ?? []).includes(index);

/** Causa de un puerto Pd sin equivalente: `port` (falta en la tabla), `multichannel` o `noOutlet`. */
export function pdPortGapCause(type, dir, index) {
  if (type === 'adc~' || type === 'dac~') return 'multichannel';
  if (pdControlInlet(type, dir, index)) return 'controlInlet';
  return dir === 'out' && (MISSING_OUTLET[type] ?? []).includes(index) ? 'noOutlet' : 'port';
}

export function pdPortGap({ srcObj, dstObj, conn, outPort, inPort, side: forced }) {
  // Los buses no tienen puerto en un lado: el llamador dice cual falla para no marcarlo como `both`.
  const [side, type, index] = forced === 'out' ? ['out', srcObj.type, conn.srcOut]
    : forced === 'in' ? ['in', dstObj.type, conn.dstIn]
      : !outPort && !inPort ? ['both', srcObj.type, conn.srcOut]
        : outPort ? ['in', dstObj.type, conn.dstIn] : ['out', srcObj.type, conn.srcOut];
  const cause = pdPortGapCause(type, side === 'in' ? 'in' : 'out', index);
  const pair = `${srcObj.type}[${conn.srcOut}]->${dstObj.type}[${conn.dstIn}]`;
  return { cause, entry: { side, type, index, cause, pair }, message: `${GAP_TEXT[cause]}: ${srcObj.type}[${conn.srcOut}] -> ${dstObj.type}[${conn.dstIn}]` };
}
