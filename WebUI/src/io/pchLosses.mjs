// Cables de un .pch que no llegan al rack, por bloque. Se cuentan aparte dos motivos: los que
// tocan un modulo sin mapear (no llegan a wireCables) y los que wireCables descarta entre modulos
// mapeados por un puerto sin equivalente. Cada cable se atribuye a un solo typeId: al extremo que
// falta y, si estan los dos mapeados, al de origen. Un cable que apunta a un modulo que ni siquiera
// esta en el dump suma en cablesToUnsupported pero no en el desglose: no hay typeId al que culpar.
// `omitted` trae solo los cables con perdida real: los pines sin ruta de audio (sync/link/gclk,
// spectral shape mod) los separa splitOmitted porque se informan, no se pierden.
export function cableLosses({ modules = [], cables = [], links, omitted = [] }) {
  const typeOf = new Map(modules.map((mod) => [`${mod.area}:${mod.index}`, mod.typeId]));
  const lost = {};
  const add = (typeId) => {
    if (typeId !== undefined) lost[typeId] = (lost[typeId] ?? 0) + 1;
  };
  let cablesToUnsupported = 0;
  for (const cable of cables) {
    const src = links.has(`${cable.area}:${cable.srcMod}`);
    const dst = links.has(`${cable.area}:${cable.dstMod}`);
    if (src && dst) continue;
    cablesToUnsupported += 1;
    add(typeOf.get(`${cable.area}:${src ? cable.dstMod : cable.srcMod}`));
  }
  for (const entry of omitted) add(typeOf.get(`${entry.cable.area}:${entry.cable.srcMod}`));
  return { cablesToUnsupported, lostCablesByTypeId: lost };
}
