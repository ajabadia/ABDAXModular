/**
 * Emisor de texto Pure Data (.pd).
 * Cada modulo es un unico objeto (#X obj); los puertos se traducen a indices de
 * inlet/outlet del objeto Pd segun la tabla, que solo declara los que ese objeto
 * puede representar de verdad. Lo que no encaja se avisa y no se cablea.
 */
const PD_PORTS = {
  midi_cv: { in: {}, out: { v_oct: 0, vel: 1 } },
  vco: { in: { v_oct: 0, fm: 1 }, out: { out: 0 } },
  vcf: { in: { in: 0, cutoff_cv: 1 }, out: { out: 0 } },
  adsr: { in: { gate: 0 }, out: { env_out: 0 } },
  vca: { in: { in: 0, cv: 1 }, out: { out: 0 } },
  mixer: { in: { in_1: 0, in_2: 1 }, out: { out: 0 } },
  lfo: { in: { rate_cv: 0 }, out: { out: 0 } },
  audio_out: { in: { in_l: 0, in_r: 1 }, out: {} },
};

const COLUMNS = 4;
const COL_WIDTH = 190;
const ROW_HEIGHT = 90;
const MARGIN = 30;

export function emitPd(graph, warnings = []) {
  const modules = graph.modules.filter((mod) => mod.exportStatus !== 'desktop_only' && mod.puredata);
  const lines = ['#N canvas 0 0 800 500 12;'];

  modules.forEach((mod, index) => {
    const x = MARGIN + (index % COLUMNS) * COL_WIDTH;
    const y = MARGIN + Math.floor(index / COLUMNS) * ROW_HEIGHT;
    lines.push(`#X obj ${x} ${y} ${mod.puredata.object};`);
  });

  const indexOf = new Map(modules.map((mod, index) => [mod.instanceId, index]));
  for (const cable of graph.cables) {
    const sourceIndex = indexOf.get(cable.from.instance);
    const destIndex = indexOf.get(cable.to.instance);
    if (sourceIndex === undefined || destIndex === undefined) continue;
    const outlet = PD_PORTS[modules[sourceIndex].moduleId]?.out?.[cable.from.port];
    const inlet = PD_PORTS[modules[destIndex].moduleId]?.in?.[cable.to.port];
    if (outlet === undefined || inlet === undefined) {
      warnings.push(`cable ${cable.id}: Pure Data no representa ${cable.from.port} -> ${cable.to.port}; se omite`);
      continue;
    }
    lines.push(`#X connect ${sourceIndex} ${outlet} ${destIndex} ${inlet};`);
  }

  lines.push('');
  return lines.join('\n');
}
