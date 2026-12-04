// Avisos de coste por muestra en Cortex-M4F: std::pow/floor/sin/cos/exp dentro de bucles de audio
// o de funciones alcanzadas desde ellos. Trabaja sobre lineas ya sin comentarios. Solo node:*.

export const EXPENSIVE = [
  { rule: 'pow-in-audio-loop', pattern: /\bstd::pow\s*\(/g, message: 'std::pow por muestra: libm en el bucle de audio (precalcular en k-rate o tabla)' },
  { rule: 'floor-in-audio-loop', pattern: /\bstd::floor\s*\(/g, message: 'std::floor por muestra: redondeo por software en Cortex-M4F (usar cast a int)' },
  { rule: 'sin-in-audio-loop', pattern: /\bstd::sin\s*\(/g, message: 'std::sin por muestra: libm en el bucle de audio (tabla o polinomio)' },
  { rule: 'cos-in-audio-loop', pattern: /\bstd::cos\s*\(/g, message: 'std::cos por muestra: libm en el bucle de audio (tabla o polinomio)' },
  { rule: 'exp-in-audio-loop', pattern: /\bstd::exp\s*\(/g, message: 'std::exp por muestra: libm en el bucle de audio (aproximar o precalcular en k-rate)' },
];

const CONTROL = ['if', 'for', 'while', 'switch', 'return'];
const LOOP = /\b(for|while)\s*\(/;
const DEFINITION = /(?:^|\s)([A-Za-z_]\w*)\s*\([^;{}]*\)(?:\s*const)?(?:\s*noexcept)?\s*\{/;
const CALL = /\b([A-Za-z_]\w*)\s*\(/g;

const braceDelta = (line) => line.split('{').length - line.split('}').length;

/** Linea que cierra el bloque abierto en `start` (o `start` si abre y cierra en la misma linea). */
function blockEnd(lines, start) {
  let depth = braceDelta(lines[start]);
  if (depth <= 0) return start;
  for (let i = start + 1; i < lines.length; i++) {
    depth += braceDelta(lines[i]);
    if (depth <= 0) return i;
  }
  return lines.length - 1;
}

/** Nombres de funcion llamados dentro del rango [start, end]. */
function callsIn(lines, [start, end]) {
  const names = new Set();
  for (let i = start; i <= end; i++) {
    for (const match of lines[i].matchAll(CALL)) names.add(match[1]);
  }
  return names;
}

/** Lineas que corren por muestra: bucles y funciones alcanzadas desde ellos (transitivo). */
function perSampleLines(lines) {
  const functions = new Map();
  const loops = [];
  lines.forEach((line, index) => {
    if (LOOP.test(line) && line.includes('{')) {
      loops.push([index, blockEnd(lines, index)]);
      return;
    }
    const definition = DEFINITION.exec(line);
    if (definition && !CONTROL.includes(definition[1])) {
      functions.set(definition[1], [index, blockEnd(lines, index)]);
    }
  });

  const hot = new Set();
  const queue = [...loops].flatMap((range) => [...callsIn(lines, range)]).filter((name) => functions.has(name));
  while (queue.length) {
    const name = queue.pop();
    if (hot.has(name)) continue;
    hot.add(name);
    for (const called of callsIn(lines, functions.get(name))) {
      if (functions.has(called) && !hot.has(called)) queue.push(called);
    }
  }

  const hotLines = new Set();
  for (const [start, end] of [...loops, ...[...hot].map((name) => functions.get(name))]) {
    for (let i = start; i <= end; i++) hotLines.add(i);
  }
  return hotLines;
}

/** Avisos { line, rule, message, text } para llamadas caras en codigo que corre por muestra. */
export function audioLoopWarnings(lines) {
  const hot = perSampleLines(lines);
  const warnings = [];
  lines.forEach((code, index) => {
    if (!hot.has(index)) return;
    for (const { rule, pattern, message } of EXPENSIVE) {
      for (const match of code.matchAll(pattern)) warnings.push({ line: index + 1, rule, message, text: match[0] });
    }
  });
  return warnings;
}
