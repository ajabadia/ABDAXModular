// Notices, load errors and session log (EN). Kept out of en.mjs to stay under 200 lines.
export const NOTICE_LABELS = {
  notice: {
    dismiss: 'Dismiss notice', unknownReason: 'unknown reason',
    loadError: 'Could not open {file}: {reason}', moreErrors: '+{n} more errors', moreErrorsOne: '+1 more error', view: 'View',
    undone: 'Undone: {label}', loadDone: 'Loaded: {file}',
    pdImported: 'Pure Data imported: {n} modules', axpImported: 'Ksoloti imported: {n} modules', axpSkipped: ' ({n} without equivalent)',
    pchImported: 'Nord Modular imported: {n} modules', pchSkipped: ' ({n} without equivalent)',
    pchSummary: '{name}: {n} modules and {c} cables imported', pchUnsupported: '; {n} without equivalent ({types})',
    pchWarnings: '; {n} warnings', pchNoModules: 'no module has an ABDModular equivalent ({n} objects skipped)',
    pchUnreadable: 'could not read the .pch',
    snapshotCablesDropped: 'Snapshot restored without {n} invalid cables ({reason})', syncCableDropped: 'Cable dropped while syncing: {detail}',
    userModulesLoaded: 'Loaded {n} user modules', userModuleSkipped: 'User module skipped: {file} ({reason})',
    userModulesFailed: 'Could not read user modules: {reason}', userModulesHttp: 'Could not read user modules (HTTP {status})',
    userModuleNoId: 'the manifest has no id',
    userModuleReserved: 'User module skipped: {file} reuses a catalog id ({id})',
  },
  noticeLog: { title: 'Notice log', badge: 'LOG', empty: 'No notices this session', clear: 'Clear' },
  preset: {
    exportFileTitle: 'EXPORT MODULE PRESET',
    exportFileHint: 'Open a file to save the module preset.',
    loadFileTitle: 'LOAD MODULE PRESET',
    loadFileHint: 'Open a preset file to apply it to the selected module.',
  },
};
