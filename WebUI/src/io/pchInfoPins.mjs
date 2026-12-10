// Pines del G1 que el modulo equivalente no tiene y se omiten a proposito (sync/link/gclk de los
// secuenciadores, spectral shape mod del SpectralOsc). No cambian el sonido, asi que sus cables se
// informan aparte: avisar de ellos como error y crear un modulo falso en el rack seria peor que
// perder el cable. El resto de cables omitidos si es un aviso y cuenta como perdida (`lost`), para
// que el recuento del informe coincida con lo que el modal ensena como aviso.
const infoPinOf = (def, dir, pin) => def?.info?.[dir]?.[pin] ?? null;

// El dump no fija que extremo es la salida: lo dice srcType/dstType (1 = salida). `defAt(area, mod)`
// devuelve el NM_MODULES del modulo o null si no esta en el dump.
export function splitOmitted(omitted, defAt) {
  const info = [];
  const warnings = [];
  const lost = [];
  const outEnd = (c) => (c.srcType === 1 ? [c.srcMod, c.srcPin] : c.dstType === 1 ? [c.dstMod, c.dstPin] : null);
  const inEnd = (c) => (c.dstType === 1 ? [c.srcMod, c.srcPin] : c.srcType === 1 ? [c.dstMod, c.dstPin] : null);
  for (const o of omitted) {
    const c = o.cable;
    const from = outEnd(c);
    const into = inEnd(c);
    const label = (from && infoPinOf(defAt(c.area, from[0]), 'out', from[1]))
      ?? (into && infoPinOf(defAt(c.area, into[0]), 'in', into[1]));
    if (label) info.push(label);
    else {
      warnings.push(`Cable ${c.srcMod}:${c.srcPin} -> ${c.dstMod}:${c.dstPin} omitido: ${o.reason}`);
      lost.push(o);
    }
  }
  return { info, warnings, lost };
}
