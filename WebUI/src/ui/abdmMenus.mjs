import { t } from '../i18n/abdmI18n.mjs';

export function buildAbdmMenus(compact = false, state = {}) {
  const fileItems = [
    { id: 100, label: t('menu.file.init'), action: 'initPatch', shortcut: 'Ctrl+N' },
    {
      id: 105,
      label: t('menu.file.examples'),
      submenu: [
        ['classic_mono_bass', 106], ['pwm_acid_lead', 107], ['lfo_sweep_pad', 108], ['fm_metallic_perc', 109],
        ['dub_chord_echo', 111], ['supersaw_trance_pad', 112], ['west_coast_fold', 113], ['cz_dwgs_keys', 114],
        ['vox_formant_choir', 115], ['acid_sync_gate', 116], ['additive_organ_bell', 117], ['sync_duet_lead', 118],
        ['generative_lfsr_perc', 119], ['ambient_pink_notch', 120], ['polyrhythm_counter_seq', 121],
      ].map(([value, id]) => ({ id, label: t(`menu.file.ex.${value}`), action: 'loadExample', value })),
    },
    { separator: true },
    { id: 101, label: t('menu.file.open'), action: 'openPatch', shortcut: 'Ctrl+O' },
    { id: 102, label: t('menu.file.save'), action: 'savePatch', shortcut: 'Ctrl+S' },
    { id: 1021, label: t('menu.file.savePatchPreset'), action: 'savePatchPreset' },
    { id: 1022, label: t('menu.file.loadPatchPreset'), action: 'loadPatchPreset' },
    { id: 1023, label: t('menu.file.saveSelection'), action: 'saveSelection', disabled: !state.selectionCount },
    { id: 1024, label: t('menu.file.loadSelection'), action: 'loadSelection' },
    { id: 1050, label: t('menu.file.importAxp'), action: 'importAxp' },
    { id: 1051, label: t('menu.file.importPd'), action: 'importPd' },
    { id: 1052, label: t('menu.file.importPch'), action: 'importPch' },
    { id: 110, label: t('menu.file.banks'), action: 'openBankManager' },
    { id: 1110, label: t('menu.file.portableBank'), action: 'openShowcaseBank' },
    { id: 1111, label: t('menu.file.mutableBank'), action: 'openMutableBank' },
    { id: 1109, label: t('menu.file.factoryBank'), action: 'openFactoryBank' },
    { separator: true },
    { id: 103, label: t('menu.file.exportAxp'), action: 'exportAxp', shortcut: 'Ctrl+E' },
    {
      id: 1031, label: t('menu.file.profile'),
      submenu: [
        { id: 1032, label: t('menu.file.stock'), action: 'axpProfile', value: 'stock', checked: (state.axpProfile || 'stock') === 'stock' },
        { id: 1033, label: t('menu.file.customPack'), action: 'axpProfile', value: 'abd_custom', checked: state.axpProfile === 'abd_custom' },
      ],
    },
    { id: 104, label: t('menu.file.exportPd'), action: 'exportPd' },
    { id: 106, label: t('menu.file.exportWav'), action: 'exportWav' },
  ];

  const editItems = [
    { id: 200, label: t('menu.edit.undo'), action: 'undo', shortcut: 'Ctrl+Z', disabled: !state.canUndo },
    { id: 201, label: t('menu.edit.redo'), action: 'redo', shortcut: 'Ctrl+Y', disabled: !state.canRedo },
    { id: 202, label: t('menu.edit.compare'), action: 'toggleAB', shortcut: 'Ctrl+Shift+B', checked: state.activeSlot === 'B' },
    { id: 203, label: t('menu.edit.copy'), action: 'copyAB', disabled: !state.hasCompareB },
    { separator: true },
    {
      id: 210, label: t('menu.edit.language'),
      submenu: [
        { id: 211, label: t('menu.edit.langEs'), action: 'locale', value: 'es' },
        { id: 212, label: t('menu.edit.langEn'), action: 'locale', value: 'en' },
      ],
    },
    {
      id: 220, label: t('menu.edit.scheme'),
      submenu: [
        { id: 221, label: t('menu.edit.dark'), action: 'uiScheme', value: 'dark' },
        { id: 222, label: t('menu.edit.light'), action: 'uiScheme', value: 'light' },
      ],
    },
    { separator: true },
    { id: 225, label: t('menu.edit.settings'), action: 'settings', shortcut: 'Ctrl+,' },
    { id: 226, label: t('menu.edit.randomizeAll'), action: 'randomizeAll' },
    { id: 230, label: t('menu.edit.panic'), action: 'panic', shortcut: 'Esc' },
  ];

  const rackItems = [
    { id: 300, label: t('menu.rack.addModule'), action: 'addModule' },
    { id: 301, label: t('menu.rack.randomizeAll'), action: 'randomizeAll' },
    { id: 305, label: t('menu.rack.notes'), action: 'patchNotes', shortcut: 'Ctrl+T' },
    {
      id: 310, label: t('menu.rack.cabinet'),
      submenu: [
        { id: 311, label: t('menu.rack.cabinetMoog'), action: 'cabinetSkin', value: 'moog' },
        { id: 312, label: t('menu.rack.cabinetDoepfer'), action: 'cabinetSkin', value: 'doepfer' },
        { id: 313, label: t('menu.rack.cabinetIndustrial'), action: 'cabinetSkin', value: 'industrial' },
      ],
    },
    { id: 314, label: t('menu.rack.faceplates'), action: 'openSkinManager' },
    { id: 315, label: t('menu.rack.routing'), action: 'openRouting' },
    {
      id: 316, label: t('menu.rack.voices'),
      submenu: [1, 2, 4, 6, 8, 12, 16].map((v) => ({
        id: 3160 + v, label: t('menu.rack.voiceN', { n: v }), action: 'maxVoices', value: String(v),
        checked: Number(state.maxPolyVoices || 8) === v,
      })),
    },
    { separator: true },
    { id: 320, label: t('menu.rack.normalled'), action: 'toggleNormalled', checked: Boolean(state.showNormalled) },
    { id: 321, label: t('menu.rack.cables'), action: 'toggleCables', shortcut: 'Ctrl+H', checked: !state.cablesHidden },
    { id: 322, label: t('menu.rack.flow'), action: 'toggleSignalPulse', checked: state.signalPulse !== false },
    {
      id: 323, label: t('menu.rack.tension'),
      submenu: [
        { id: 3231, label: t('menu.rack.tensionLow'), action: 'cableTension', value: '0', checked: Number(state.cableTension || 0) === 0 },
        { id: 3232, label: t('menu.rack.tensionBalanced'), action: 'cableTension', value: '0.45', checked: Number(state.cableTension || 0) === 0.45 },
        { id: 3233, label: t('menu.rack.tensionHigh'), action: 'cableTension', value: '0.85', checked: Number(state.cableTension || 0) === 0.85 },
      ],
    },
    {
      id: 325, label: t('menu.rack.visibility'),
      submenu: [
        { id: 326, label: t('menu.rack.audio'), action: 'toggleSignal', value: 'audio', checked: !state.hiddenSignals?.has?.('audio') },
        { id: 327, label: t('menu.rack.cv'), action: 'toggleSignal', value: 'cv', checked: !state.hiddenSignals?.has?.('cv') },
        { id: 328, label: t('menu.rack.gate'), action: 'toggleSignal', value: 'gate', checked: !state.hiddenSignals?.has?.('gate') },
      ],
    },
    { id: 331, label: t('menu.rack.minimap'), action: 'toggleMinimap', checked: Boolean(state.minimapOpen) },
    { id: 332, label: t('menu.rack.cpuMeter'), action: 'toggleCpuMeter', shortcut: 'F3', checked: Boolean(state.cpuMeterEnabled) },
    { separator: true },
    { id: 330, label: t('menu.rack.diag440'), action: 'toggleDiag440', checked: Boolean(state.diag440) },
    ...(!state.isNative ? [{ id: 340, label: t('menu.rack.audit'), action: 'toggleAudit', shortcut: 'Ctrl+Alt+M' }] : []),
  ];

  const helpItems = [
    { id: 900, label: t('menu.help.shortcuts'), action: 'shortcuts' },
    { id: 902, label: t('menu.help.noticeLog'), action: 'noticeLog' },
    { id: 901, label: t('menu.help.about'), action: 'about', shortcut: 'F1' },
  ];

  if (compact) {
    return [{
      name: '≡',
      items: [
        { label: t('menu.top.file'), submenu: fileItems },
        { label: t('menu.top.edit'), submenu: editItems },
        { label: t('menu.top.rack'), submenu: rackItems },
        { separator: true },
        { label: t('menu.top.help'), submenu: helpItems },
      ],
    }];
  }

  return [
    { name: t('menu.top.file'), items: fileItems },
    { name: t('menu.top.edit'), items: editItems },
    { name: t('menu.top.rack'), items: rackItems },
    { name: t('menu.top.help'), items: helpItems },
  ];
}
