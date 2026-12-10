// Navbar menu labels (EN). Kept out of en.mjs to stay under the 200 line limit.
export const MENU_LABELS = {
  top: { file: 'File', edit: 'Edit', rack: 'Rack', help: 'Help' },
  file: {
    init: 'Init Classic Mono Bass', examples: 'Example Patches',
    ex: {
      classic_mono_bass: 'Classic Mono Bass', pwm_acid_lead: 'PWM Acid Lead', lfo_sweep_pad: 'LFO Sweep Pad', fm_metallic_perc: 'FM Metallic Bass',
      dub_chord_echo: 'Dub Chord Echo', supersaw_trance_pad: 'Supersaw Trance Pad', west_coast_fold: 'West Coast Fold', cz_dwgs_keys: 'CZ DWGS Keys',
      vox_formant_choir: 'Vox Formant Choir', acid_sync_gate: 'Acid Sync Gate', additive_organ_bell: 'Additive Organ Bell', sync_duet_lead: 'Sync Duet Lead',
      generative_lfsr_perc: 'Generative LFSR Perc', ambient_pink_notch: 'Ambient Pink Notch', polyrhythm_counter_seq: 'Polyrhythm Counter Seq',
    },
    openGroup: 'Open / Load...', saveGroup: 'Save...', importGroup: 'Import...', banksGroup: 'Banks...', exportGroup: 'Export...',
    open: 'Open Patch (.abdmod)...', save: 'Save Patch (.abdmod)', savePatchPreset: 'Save patch preset...', loadPatchPreset: 'Load patch preset...', saveSelection: 'Save selection...', loadSelection: 'Import selection...', importAxp: 'Import Ksoloti (.axp)...', importPd: 'Import Pure Data (.pd)...', importPch: 'Import Nord Modular (.pch)...',
    banks: 'Banks (.abdmodbank)...', portableBank: 'Ksoloti Portable Bank', mutableBank: 'Mutable Showcase Bank', factoryBank: 'Factory Bank',
    exportAxp: 'Export Ksoloti (.axp)...', profile: 'Ksoloti Export Profile', stock: 'Stock (Axoloti/Ksoloti)', customPack: 'Pack ABD Custom (.axo)', exportPd: 'Export Pure Data (.pd)...',
    exportWav: 'Export WAV (.wav)...',
  },
  edit: {
    undo: 'Undo', redo: 'Redo', compare: 'Compare A/B', copy: 'Copy A to B',
    language: 'Language', langEs: 'Espanol (ES)', langEn: 'English (EN)',
    scheme: 'UI Scheme', dark: 'Dark', light: 'Light',
    settings: 'Global Settings...', randomizeAll: 'Randomize Patch...', panic: 'All Notes Off (Panic)',
  },
  rack: {
    addModule: 'Add Module...', randomizeAll: 'Randomize Patch...', notes: 'Patch Notes...',
    cabinet: 'Cabinet Skin', cabinetMoog: 'Moog (Walnut)', cabinetDoepfer: 'Doepfer (Aluminum)', cabinetIndustrial: 'Industrial (Graphite)',
    faceplates: 'Faceplates / Skins...', routing: 'Multiport Routing...',
    voices: 'Polyphony Voices', voiceN: '{n} Voices',
    normalled: 'Show Normalled Cables', cables: 'Show Cables', flow: 'Signal Flow Animation',
    tension: 'Cable Tension', tensionLow: 'Relaxed (Low)', tensionBalanced: 'Balanced', tensionHigh: 'Tight (High)',
    visibility: 'Signal Visibility', audio: 'Audio', cv: 'CV', gate: 'Gate / TRIG',
    minimap: 'Rack Minimap', cpuMeter: 'CPU Meter', diag440: '440 Hz Diagnostic Tone', audit: 'Monaco Audit Drawer...',
  },
  help: { shortcuts: 'Keyboard Shortcuts...', about: 'About ABDAXModular...', noticeLog: 'Notice log...' },
};
