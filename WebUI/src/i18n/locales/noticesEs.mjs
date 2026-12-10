// Avisos, errores de carga y log de sesion (ES). Separado de es.mjs por el limite de 200 lineas.
export const NOTICE_LABELS = {
  notice: {
    dismiss: 'Cerrar aviso', unknownReason: 'razon desconocida',
    loadError: 'Error al abrir {file}: {reason}', moreErrors: '+{n} errores', moreErrorsOne: '+1 error', view: 'Ver',
    undone: 'Deshecho: {label}', loadDone: 'Cargado: {file}',
    pdImported: 'Pure Data importado: {n} modulos', axpImported: 'Ksoloti importado: {n} modulos', axpSkipped: ' ({n} sin equivalencia)',
    pchImported: 'Nord Modular importado: {n} modulos', pchSkipped: ' ({n} sin equivalencia)',
    pchSummary: '{name}: {n} modulos y {c} cables importados', pchUnsupported: '; {n} sin equivalencia ({types})',
    pchWarnings: '; {n} avisos', pchNoModules: 'ningun modulo tiene equivalente en ABDModular ({n} objetos omitidos)',
    pchUnreadable: 'no se pudo leer el .pch',
    snapshotCablesDropped: 'Snapshot restaurado sin {n} cables invalidos ({reason})', syncCableDropped: 'Cable descartado al sincronizar: {detail}',
    userModulesLoaded: 'Cargados {n} modulos de usuario', userModuleSkipped: 'Modulo de usuario descartado: {file} ({reason})',
    userModulesFailed: 'No se pudieron leer los modulos de usuario: {reason}', userModulesHttp: 'No se pudieron leer los modulos de usuario (HTTP {status})',
    userModuleNoId: 'el manifiesto no declara id',
    userModuleReserved: 'Modulo de usuario descartado: {file} usa un id del catalogo ({id})',
  },
  noticeLog: { title: 'Registro de avisos', badge: 'LOG', empty: 'Sin avisos en esta sesion', clear: 'Limpiar' },
  preset: {
    exportFileTitle: 'EXPORTAR PRESET DE MODULO',
    exportFileHint: 'Abre el fichero donde quieras guardar el preset de modulo.',
    loadFileTitle: 'CARGAR PRESET DE MODULO',
    loadFileHint: 'Abre un fichero de preset para aplicarlo al modulo seleccionado.',
  },
};
