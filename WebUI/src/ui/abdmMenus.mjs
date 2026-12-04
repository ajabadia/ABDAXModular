export function buildAbdmMenus(compact = false, state = {}) {
  const fileItems = [
    { id: 100, label: 'Init Classic Mono Bass', labelEs: 'Init Classic Mono Bass', action: 'initPatch', shortcut: 'Ctrl+N' },
    {
      id: 105,
      label: 'Example Patches',
      labelEs: 'Patches de Ejemplo',
      submenu: [
        { id: 106, label: 'Classic Mono Bass', labelEs: 'Classic Mono Bass', action: 'loadExample', value: 'classic_mono_bass' },
        { id: 107, label: 'PWM Acid Lead', labelEs: 'PWM Acid Lead', action: 'loadExample', value: 'pwm_acid_lead' },
        { id: 108, label: 'LFO Sweep Pad', labelEs: 'LFO Sweep Pad', action: 'loadExample', value: 'lfo_sweep_pad' },
        { id: 109, label: 'FM Metallic Bass', labelEs: 'FM Metallic Bass', action: 'loadExample', value: 'fm_metallic_perc' },
        { id: 111, label: 'Dub Chord Echo', labelEs: 'Dub Chord Echo', action: 'loadExample', value: 'dub_chord_echo' },
        { id: 112, label: 'Supersaw Trance Pad', labelEs: 'Supersaw Trance Pad', action: 'loadExample', value: 'supersaw_trance_pad' },
        { id: 113, label: 'West Coast Fold', labelEs: 'West Coast Fold', action: 'loadExample', value: 'west_coast_fold' },
        { id: 114, label: 'CZ DWGS Keys', labelEs: 'CZ DWGS Keys', action: 'loadExample', value: 'cz_dwgs_keys' },
        { id: 115, label: 'Vox Formant Choir', labelEs: 'Vox Formant Choir', action: 'loadExample', value: 'vox_formant_choir' },
        { id: 116, label: 'Acid Sync Gate', labelEs: 'Acid Sync Gate', action: 'loadExample', value: 'acid_sync_gate' },
        { id: 117, label: 'Additive Organ Bell', labelEs: 'Additive Organ Bell', action: 'loadExample', value: 'additive_organ_bell' },
        { id: 118, label: 'Sync Duet Lead', labelEs: 'Sync Duet Lead', action: 'loadExample', value: 'sync_duet_lead' },
        { id: 119, label: 'Generative LFSR Perc', labelEs: 'Generative LFSR Perc', action: 'loadExample', value: 'generative_lfsr_perc' },
        { id: 120, label: 'Ambient Pink Notch', labelEs: 'Ambient Pink Notch', action: 'loadExample', value: 'ambient_pink_notch' },
        { id: 121, label: 'Polyrhythm Counter Seq', labelEs: 'Polyrhythm Counter Seq', action: 'loadExample', value: 'polyrhythm_counter_seq' },
      ],
    },
    { separator: true },
    { id: 101, label: 'Open Patch (.abdmod)...', labelEs: 'Abrir Patch (.abdmod)...', action: 'openPatch', shortcut: 'Ctrl+O' },
    { id: 102, label: 'Save Patch (.abdmod)', labelEs: 'Guardar Patch (.abdmod)', action: 'savePatch', shortcut: 'Ctrl+S' },
    { id: 105, label: 'Import Ksoloti (.axp)...', labelEs: 'Importar Ksoloti (.axp)...', action: 'importAxp' },
    { id: 1051, label: 'Import Pure Data (.pd)...', labelEs: 'Importar Pure Data (.pd)...', action: 'importPd' },
    { id: 110, label: 'Banks (.abdmodbank)...', labelEs: 'Bancos (.abdmodbank)...', action: 'openBankManager' },
    { separator: true },
    { id: 103, label: 'Export Ksoloti (.axp)...', labelEs: 'Exportar Ksoloti (.axp)...', action: 'exportAxp', shortcut: 'Ctrl+E' },
    {
      id: 1031, label: 'Ksoloti Export Profile', labelEs: 'Perfil Export Ksoloti',
      submenu: [
        { id: 1032, label: 'Stock (Axoloti/Ksoloti)', labelEs: 'Stock (Axoloti/Ksoloti)', action: 'axpProfile', value: 'stock', checked: (state.axpProfile || 'stock') === 'stock' },
        { id: 1033, label: 'Pack ABD Custom (.axo)', labelEs: 'Pack ABD Custom (.axo)', action: 'axpProfile', value: 'abd_custom', checked: state.axpProfile === 'abd_custom' },
      ],
    },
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
    { id: 225, label: 'Global Settings...', labelEs: 'Ajustes Globales...', action: 'settings', shortcut: 'Ctrl+,' },
    { id: 230, label: 'All Notes Off (Panic)', labelEs: 'Silenciar Notas (Panic)', action: 'panic', shortcut: 'Esc' },
  ];

  const rackItems = [
    { id: 300, label: 'Add Module...', labelEs: 'Anadir Modulo...', action: 'addModule' },
    { id: 305, label: 'Patch Notes...', labelEs: 'Notas del Patch...', action: 'patchNotes', shortcut: 'Ctrl+T' },
    {
      id: 310, label: 'Cabinet Skin', labelEs: 'Mueble 3U',
      submenu: [
        { id: 311, label: 'Moog (Walnut)', labelEs: 'Moog (Nogal)', action: 'cabinetSkin', value: 'moog' },
        { id: 312, label: 'Doepfer (Aluminum)', labelEs: 'Doepfer (Aluminio)', action: 'cabinetSkin', value: 'doepfer' },
        { id: 313, label: 'Industrial (Graphite)', labelEs: 'Industrial (Grafito)', action: 'cabinetSkin', value: 'industrial' },
      ],
    },
    { id: 314, label: 'Faceplates / Skins...', labelEs: 'Caratulas / Skins...', action: 'openSkinManager' },
    { id: 315, label: 'Multiport Routing...', labelEs: 'Ruteo Multipuerto...', action: 'openRouting' },
    {
      id: 316, label: 'Polyphony Voices', labelEs: 'Voces (Polifonia)',
      submenu: [1, 2, 4, 6, 8, 12, 16].map((v) => ({
        id: 3160 + v, label: `${v} Voices`, labelEs: `${v} Voces`, action: 'maxVoices', value: String(v),
        checked: Number(state.maxPolyVoices || 8) === v,
      })),
    },
    { separator: true },
    { id: 320, label: 'Show Normalled Cables', labelEs: 'Mostrar Cables Normalled', action: 'toggleNormalled', checked: Boolean(state.showNormalled) },
    { id: 321, label: 'Show Cables', labelEs: 'Mostrar Cables', action: 'toggleCables', shortcut: 'Ctrl+H', checked: !state.cablesHidden },
    { id: 322, label: 'Signal Flow Animation', labelEs: 'Animacion Flujo (out -> in)', action: 'toggleSignalPulse', checked: state.signalPulse !== false },
    {
      id: 323, label: 'Cable Tension', labelEs: 'Tension de Cables',
      submenu: [
        { id: 3231, label: 'Relaxed (Low)', labelEs: 'Relajados', action: 'cableTension', value: '0', checked: Number(state.cableTension || 0) === 0 },
        { id: 3232, label: 'Balanced', labelEs: 'Equilibrados', action: 'cableTension', value: '0.45', checked: Number(state.cableTension || 0) === 0.45 },
        { id: 3233, label: 'Tight (High)', labelEs: 'Tensos', action: 'cableTension', value: '0.85', checked: Number(state.cableTension || 0) === 0.85 },
      ],
    },
    {
      id: 325, label: 'Signal Visibility', labelEs: 'Filtro de Cables',
      submenu: [
        { id: 326, label: 'Audio', labelEs: 'Audio', action: 'toggleSignal', value: 'audio', checked: !state.hiddenSignals?.has?.('audio') },
        { id: 327, label: 'CV', labelEs: 'CV', action: 'toggleSignal', value: 'cv', checked: !state.hiddenSignals?.has?.('cv') },
        { id: 328, label: 'Gate / TRIG', labelEs: 'Gate / TRIG', action: 'toggleSignal', value: 'gate', checked: !state.hiddenSignals?.has?.('gate') },
      ],
    },
    { separator: true },
    { id: 330, label: '440 Hz Diagnostic Tone', labelEs: 'Tono Diagnostico 440 Hz', action: 'toggleDiag440', checked: Boolean(state.diag440) },
    ...(!state.isNative ? [{ id: 340, label: 'Monaco Audit Drawer...', labelEs: 'Cajon Auditoria Monaco...', action: 'toggleAudit', shortcut: 'Ctrl+Alt+M' }] : []),
  ];

  const helpItems = [
    { id: 900, label: 'Keyboard Shortcuts...', labelEs: 'Atajos de Teclado...', action: 'shortcuts' },
    { id: 901, label: 'About ABDAXModular...', labelEs: 'Acerca de ABDAXModular...', action: 'about', shortcut: 'F1' },
  ];

  if (compact) {
    return [
      {
        name: '≡',
        nameEs: '≡',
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
