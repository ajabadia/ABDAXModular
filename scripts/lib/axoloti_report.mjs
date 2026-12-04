import { code, toPosix, listLines } from './axoloti_catalog.mjs';
import { portableSummary } from './axoloti_audit_core.mjs';

export function formatReport(result) {
  const summary = portableSummary(result);
  const lines = [];
  const push = (line = '') => lines.push(line);
  push('# Auditoria .axo original vs indice Ksoloti');
  push('');
  push('Generado por ' + code('scripts/axoloti_vs_ksoloti_diff.mjs') + '.');
  push('');
  push('- Ruta solicitada: ' + code(toPosix(result.requestedAxoRoot)));
  push('- Ruta escaneada: ' + code(toPosix(result.axoRoot)));
  if (toPosix(result.requestedAxoRoot) !== toPosix(result.axoRoot))
    push('- **Aviso:** la ruta solicitada no existe en este equipo; los totales corresponden al catalogo factory disponible.');
  push('- Ficheros ' + code('.axo') + ' escaneados: **' + result.axoCount + '**');
  push('- Entradas en ' + code('ksoloti_index.json') + ': **' + result.indexCount + '**');
  push('- Objetos emparejados por ruta relativa: **' + result.matched + '**');
  push('- Solo en el catalogo .axo: **' + result.onlyAxo.length + '**');
  push('- Solo en ' + code('ksoloti_index.json') + ': **' + result.onlyIndex.length + '**');
  if (result.axo.skipped.length)
    push('- Ficheros sin objeto reconocible: **' + result.axo.skipped.length + '**');
  push('');
  push('## a) Objetos .axo ausentes de ' + code('ksoloti_index.json'));
  push('');
  push(listLines(result.onlyAxo, (entry) => '- ' + code(entry.relativePath) + ' (id ' + code(entry.id) + ', tipo ' + code(entry.kind) + ', ' + entry.inlets.length + ' in / ' + entry.outlets.length + ' out / ' + entry.params.length + ' params)'));
  push('');
  const sameIdList = result.sameIdDifferentPath.map((entry) => code(entry.relativePath)).join(', ');
  push('De estos, **' + result.sameIdDifferentPath.length + '** tienen un id homonimo en el indice pero en otra ruta: ' + (sameIdList || 'ninguno') + '.');
  push('');
  push('## b) Entradas del indice ausentes del catalogo .axo');
  push('');
  push(listLines(result.onlyIndex, (entry) => '- ' + code(entry.relativePath) + ' (id ' + code(entry.id) + ', libreria ' + code(entry.library) + ')'));
  push('');
  push('De estas, **' + result.indexSameIdDifferentPath.length + '** tienen un id homonimo en el catalogo .axo pero en otra ruta.');
  push('');
  push('## c) Modulos portable y su objeto primario');
  push('');
  push('De los **' + summary.total + '** modulos portable: **' + summary.equal + '** existen en ambos con puertos iguales, **' + summary.different + '** difieren en puertos, **' + summary.indexOnly + '** solo estan en el indice, **' + summary.axoOnly + '** solo en .axo y **' + summary.neither + '** no se resuelven en ninguno.');
  push('');
  push('| Modulo | Objeto | Estado | Inlets indice/.axo | Outlets indice/.axo |');
  push('| --- | --- | --- | --- | --- |');
  for (const row of result.portable)
  {
    const inlets = row.ports ? row.indexEntry.inlets.length + '/' + row.axoEntry.inlets.length : '-';
    const outlets = row.ports ? row.indexEntry.outlets.length + '/' + row.axoEntry.outlets.length : '-';
    let status = row.status;
    if (row.status === 'both-different')
    {
      const detail = (label, comparison) => {
        const missing = comparison.missingInAxo.map((port) => port.name + ':' + port.tag);
        const extra = comparison.extraInAxo.map((port) => port.name + ':' + port.tag);
        return label + ' falta en .axo [' + (missing.length ? missing.join(', ') : '-') + '], extra en .axo [' + (extra.length ? extra.join(', ') : '-') + ']';
      };
      status += ' (' + detail('inlets', row.ports.inlets) + '; ' + detail('outlets', row.ports.outlets) + ')';
    }
    if (!row.type) status = 'sin objeto axoloti';
    if (row.axoMatches > 1 || row.indexMatches > 1) status += ' [resolucion ambigua por basename]';
    push('| ' + code(row.moduleId) + ' | ' + code(row.type ?? '-') + ' | ' + status + ' | ' + inlets + ' | ' + outlets + ' |');
  }
  push('');
  push('## Objetos interesantes para futuros modulos');
  push('');
  const countPrefix = (prefix) => result.onlyAxo.filter((entry) => entry.relativePath.startsWith(prefix)).length;
  push('- **Osciladores Brds (' + countPrefix('osc/brds/') + ')**: la familia ' + code('osc/brds/*') + ' del arbol original no aparece en el indice; incluye FM, granular, plucked, bowed, blown y ruidos filtrados, material directo para ampliar VCOs.');
  push('- **Efectos complejos (' + countPrefix('fx/') + ')**: ' + code('fx/lmnts') + ', ' + code('fx/clds') + ', ' + code('fx/rngs') + ' y ' + code('fx/wrps') + ' aportan reverbs, chorus, vocoder y pitch shifting; son candidatos de altas prestaciones pero exigen buffers y parametros adicionales.');
  push('- **Convolucion**: ' + code('filter/convolution') + ' no esta indexado y es la base natural para un modulo de reverb por IR o cabinet.');
  push('- **Macro oscillator**: ' + code('macro_osc') + ' referencia ' + code('osc/sine harmonics') + ', que solo existe en el indice; hay que localizarlo en ' + code('axoloti-contrib') + ' o ' + code('ksoloti-objects') + ' antes de portarlo.');
  push('- **VCO**: el objeto ' + code('osc/brds/saw') + ' difiere entre catalogos (inlet ' + code('reset') + ' y tipo de salida ' + code('wave') + '); conviene decidir si ABDAX usa la variante con reset o la original antes de fijar el contrato.');
  push('- **Backlog del indice**: las ' + result.onlyIndex.length + ' entradas sin ruta en el arbol escaneado pertenecen mayoritariamente a autores de ' + code('axoloti-contrib') + '; son una lista de portabilidad, no objetos del arbol original.');
  push('');
  push('## Lectura rapida');
  push('');
  push('- Las diferencias de puertos se calculan comparando nombre y tipo (' + code('tag') + ') de cada inlet; los outlets se muestran como conteo.');
  push('- En ' + code('audio_in') + ', ' + code('midi_cv') + ' y ' + code('noise_sh') + ' el indice declara 0 outlets; sus diferencias pueden reflejar metadatos incompletos del indice, no un cambio real del objeto.');
  push('- Un objeto puede resolverse por ruta exacta, id exacto o basename; la ultima opcion puede ser ambigua y se marca en la tabla.');
  push('- Los objetos presentes solo en el indice son candidatos a portar desde ' + code('axoloti-contrib') + ' o ' + code('ksoloti-objects') + ', no desde el arbol original.');
  push('');
  return lines.join('\n');
}

