// Clasificacion de huecos y tablas "top" de la auditoria .pd. Vive aparte para que el audit se
// quede con el recorrido del arbol y este fichero con las listas de nombres y los agregados.

// Listas de nombres sin mapear: alias, specs y ruido silenciado no llegan hasta aqui.
const list = (names) => new Set(names.split(' '));
export const DSP_INFRA = list('print~ samplerate~ block~ tabsend~ tabreceive~ siginfo~ pd~ switch~ dspobj~ vsnapshot~ printer~ writesf~');
export const DSP_MATH = list('min~ max~ pow~ sqrt~ rsqrt~ log~ exp~ lrshift~ q8_sqrt~ q8_rsqrt~ dbtorms~ rmstodb~ dbtopow~ powtodb~ <~ <=~ >=~ ==~ !=~ &&~ ||~ &~ |~ %~ <<~ >>~');
export const CONTROL_MUSIC = list('bang b del adsr gadsr beat-maker clock');

/** Clase de un objeto sin mapear: dsp, dspMath, infra, control musical, o null si es fontaneria. */
export const unmappedKind = (type) => (DSP_INFRA.has(type) ? 'infra' : CONTROL_MUSIC.has(type) ? 'control'
  : type.includes('~') ? (DSP_MATH.has(type) ? 'dspMath' : 'dsp') : null);

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);

/** Contadores de la auditoria: tablas de huecos, top por categoria de ruido y fontaneria. */
export const createAuditTops = () => ({
  unmapped: { dsp: new Map(), dspMath: new Map(), infra: new Map(), control: new Map() },
  unsupported: new Map(), gui: new Map(), message: new Map(), directive: new Map(),
  plumbing: { count: 0, types: new Set() },
});

/** Suma un objeto sin mapear al top general y al de su clase; devuelve la clase o null. */
export const countUnsupported = (tops, type) => {
  bump(tops.unsupported, type);
  const kind = unmappedKind(type);
  if (kind) { bump(tops.unmapped[kind], type); return kind; }
  tops.plumbing.count += 1;
  tops.plumbing.types.add(type);
  return null;
};

/** Suma un objeto silenciado a su tabla; devuelve 'message', 'gui' o 'directive'. */
export const countIgnored = (tops, obj) => {
  const kind = obj.kind === 'message' || obj.kind === 'gui' ? obj.kind : 'directive';
  bump(tops[kind], obj.type);
  return kind;
};

/** Entradas ordenadas de mayor a menor y recortadas a n. */
export const sortedTop = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);

/** Top como texto "nombre(n) nombre(n)", o "-" si esta vacio. */
export const top = (map, n = 8) => sortedTop(map, n).map(([k, v]) => `${k}(${v})`).join(' ') || '-';

/** Suma un cable sin puerto a su causa, tipo y outlet: solo `port` es una entrada de tabla. */
export const countPortGap = (gaps, entry) => {
  const key = `${entry.cause ?? 'port'}:${entry.type}.${entry.side}`;
  const map = gaps.get(key) ?? new Map();
  map.set(entry.index, (map.get(entry.index) ?? 0) + 1);
  gaps.set(key, map);
};

/** Desglose legible del hueco: `+~.out#0(2) dac~.in#2(1)`. */
export const portGapText = (gaps, n = 6) => [...gaps]
  .map(([key, map]) => `${key}${sortedTop(map, n).map(([idx, count]) => `#${idx}(${count})`).join('')}`)
  .join(' ') || '-';
