// Etiquetas de los menus de la navbar (ES). Separadas de es.mjs para respetar el limite de 200 lineas.
export const MENU_LABELS = {
  top: { file: 'Archivo', edit: 'Edicion', rack: 'Rack', help: 'Ayuda' },
  file: {
    init: 'Init Classic Mono Bass', examples: 'Patches de Ejemplo',
    ex: {
      classic_mono_bass: 'Classic Mono Bass', pwm_acid_lead: 'PWM Acid Lead', lfo_sweep_pad: 'LFO Sweep Pad', fm_metallic_perc: 'FM Metallic Bass',
      dub_chord_echo: 'Dub Chord Echo', supersaw_trance_pad: 'Supersaw Trance Pad', west_coast_fold: 'West Coast Fold', cz_dwgs_keys: 'CZ DWGS Keys',
      vox_formant_choir: 'Vox Formant Choir', acid_sync_gate: 'Acid Sync Gate', additive_organ_bell: 'Additive Organ Bell', sync_duet_lead: 'Sync Duet Lead',
      generative_lfsr_perc: 'Generative LFSR Perc', ambient_pink_notch: 'Ambient Pink Notch', polyrhythm_counter_seq: 'Polyrhythm Counter Seq',
    },
    openGroup: 'Abrir / Cargar...', saveGroup: 'Guardar...', importGroup: 'Importar...', banksGroup: 'Bancos...', exportGroup: 'Exportar...',
    open: 'Abrir Patch (.abdmod)...', save: 'Guardar Patch (.abdmod)', savePatchPreset: 'Guardar preset de patch...', loadPatchPreset: 'Cargar preset de patch...', saveSelection: 'Guardar seleccion...', loadSelection: 'Importar seleccion...', importAxp: 'Importar Ksoloti (.axp)...', importPd: 'Importar Pure Data (.pd)...', importPch: 'Importar Nord Modular (.pch)...',
    banks: 'Bancos (.abdmodbank)...', portableBank: 'Banco Ksoloti Portable', mutableBank: 'Banco Mutable Showcase', factoryBank: 'Banco de fabrica',
    exportAxp: 'Exportar Ksoloti (.axp)...', profile: 'Perfil Export Ksoloti', stock: 'Stock (Axoloti/Ksoloti)', customPack: 'Pack ABD Custom (.axo)', exportPd: 'Exportar Pure Data (.pd)...',
    exportWav: 'Exportar WAV (.wav)...',
  },
  edit: {
    undo: 'Deshacer', redo: 'Rehacer', compare: 'Comparar A / B', copy: 'Copiar A -> B',
    language: 'Idioma', langEs: 'Espanol (ES)', langEn: 'English (EN)',
    scheme: 'Esquema UI', dark: 'Oscuro', light: 'Claro',
    settings: 'Ajustes Globales...', randomizeAll: 'Aleatorizar Patch...', panic: 'Silenciar Notas (Panic)',
  },
  rack: {
    addModule: 'Anadir Modulo...', randomizeAll: 'Aleatorizar Patch...', notes: 'Notas del Patch...',
    cabinet: 'Mueble 3U', cabinetMoog: 'Moog (Nogal)', cabinetDoepfer: 'Doepfer (Aluminio)', cabinetIndustrial: 'Industrial (Grafito)',
    faceplates: 'Caratulas / Skins...', routing: 'Ruteo Multipuerto...',
    voices: 'Voces (Polifonia)', voiceN: '{n} Voces',
    normalled: 'Mostrar Cables Normalled', cables: 'Mostrar Cables', flow: 'Animacion Flujo (out -> in)',
    tension: 'Tension de Cables', tensionLow: 'Relajados', tensionBalanced: 'Equilibrados', tensionHigh: 'Tensos',
    visibility: 'Filtro de Cables', audio: 'Audio', cv: 'CV', gate: 'Gate / TRIG',
    minimap: 'Minimapa del Rack', cpuMeter: 'Medidor de CPU', diag440: 'Tono Diagnostico 440 Hz', audit: 'Cajon Auditoria Monaco...',
  },
  help: { shortcuts: 'Atajos de Teclado...', about: 'Acerca de ABDAXModular...', noticeLog: 'Registro de avisos...' },
};
