export function buildAbdmMenus(compact = false, state = {}) {
  const fileItems = [
    { id: 100, label: 'Init Classic Mono Bass', labelEs: 'Init Classic Mono Bass', action: 'initPatch', shortcut: 'Ctrl+N' },
    { separator: true },
    { id: 101, label: 'Open Patch (.abdmod)...', labelEs: 'Abrir Patch (.abdmod)...', action: 'openPatch', shortcut: 'Ctrl+O' },
    { id: 102, label: 'Save Patch (.abdmod)', labelEs: 'Guardar Patch (.abdmod)', action: 'savePatch', shortcut: 'Ctrl+S' },
    { separator: true },
    { id: 103, label: 'Export Ksoloti (.axp)...', labelEs: 'Exportar Ksoloti (.axp)...', action: 'exportAxp', shortcut: 'Ctrl+E' },
    { id: 104, label: 'Export Pure Data (.pd)...', labelEs: 'Exportar Pure Data (.pd)...', action: 'exportPd' },
  ];

  const editItems = [
    { id: 200, label: 'Undo', labelEs: 'Deshacer', action: 'undo', shortcut: 'Ctrl+Z', disabled: !state.canUndo },
    { id: 201, label: 'Redo', labelEs: 'Rehacer', action: 'redo', shortcut: 'Ctrl+Y', disabled: !state.canRedo },
    { id: 202, label: 'Compare A/B', labelEs: 'Comparar A / B', action: 'toggleAB', shortcut: 'Ctrl+Shift+B', checked: state.activeSlot === 'B' },
    { id: 203, label: 'Copy A to B', labelEs: 'Copiar A -> B', action: 'copyAB', disabled: !state.hasCompareB },
    { separator: true },
    {
      id: 210, label: 'Language', labelEs: 'Idioma',
      submenu: [
        { id: 211, label: 'Espanol (ES)', labelEs: 'Espanol (ES)', action: 'locale', value: 'es' },
        { id: 212, label: 'English (EN)', labelEs: 'English (EN)', action: 'locale', value: 'en' },
      ],
    },
    {
      id: 220, label: 'UI Scheme', labelEs: 'Esquema UI',
      submenu: [
        { id: 221, label: 'Dark', labelEs: 'Oscuro', action: 'uiScheme', value: 'dark' },
        { id: 222, label: 'Light', labelEs: 'Claro', action: 'uiScheme', value: 'light' },
      ],
    },
    { separator: true },
    { id: 230, label: 'All Notes Off (Panic)', labelEs: 'Silenciar Notas (Panic)', action: 'panic', shortcut: 'Esc' },
  ];

  const rackItems = [
    { id: 300, label: 'Add Module...', labelEs: 'Anadir Modulo...', action: 'addModule' },
    {
      id: 310, label: 'Cabinet Skin', labelEs: 'Mueble 3U',
      submenu: [
        { id: 311, label: 'Moog (Walnut)', labelEs: 'Moog (Nogal)', action: 'cabinetSkin', value: 'moog' },
        { id: 312, label: 'Doepfer (Aluminum)', labelEs: 'Doepfer (Aluminio)', action: 'cabinetSkin', value: 'doepfer' },
        { id: 313, label: 'Industrial (Graphite)', labelEs: 'Industrial (Grafito)', action: 'cabinetSkin', value: 'industrial' },
      ],
    },
    { separator: true },
    { id: 320, label: 'Show Normalled Cables', labelEs: 'Mostrar Cables Normalled', action: 'toggleNormalled', checked: Boolean(state.showNormalled) },
    { id: 321, label: 'Show Cables', labelEs: 'Mostrar Cables', action: 'toggleCables', shortcut: 'H', checked: !state.cablesHidden },
    { separator: true },
    { id: 330, label: '440 Hz Diagnostic Tone', labelEs: 'Tono Diagnostico 440 Hz', action: 'toggleDiag440', checked: Boolean(state.diag440) },
  ];

  const helpItems = [
    { id: 901, label: 'About ABDAXModular...', labelEs: 'Acerca de ABDAXModular...', action: 'about', shortcut: 'F1' },
  ];

  if (compact) {
    return [
      {
        name: 'Menu',
        nameEs: 'Menu',
        items: [
          { label: 'File', labelEs: 'Archivo', submenu: fileItems },
          { label: 'Edit', labelEs: 'Edicion', submenu: editItems },
          { label: 'Rack', labelEs: 'Rack', submenu: rackItems },
          { separator: true },
          { label: 'Help', labelEs: 'Ayuda', submenu: helpItems },
        ],
      },
    ];
  }

  return [
    { name: 'File', nameEs: 'Archivo', items: fileItems },
    { name: 'Edit', nameEs: 'Edicion', items: editItems },
    { name: 'Rack', nameEs: 'Rack', items: rackItems },
    { name: 'Help', nameEs: 'Ayuda', items: helpItems },
  ];
}
