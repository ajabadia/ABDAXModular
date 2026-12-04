const clone = (v) => JSON.parse(JSON.stringify(v));

const DEFAULT_SURFACES = {
  keyboard: { target: 'all', channel: 0 },
  pads: { target: 'all', channel: 9 },
  seq: { target: 'all', channel: 0 },
  arp: { target: 'all', channel: 0 },
};

const createEmptyRouting = () => ({
  midiInputs: {},
  midiOutputs: {},
  audioInputs: {},
  audioOutputs: {},
  surfaces: clone(DEFAULT_SURFACES),
});

let state = createEmptyRouting();

export function getAbdmRoutingState() {
  return state;
}

export function setInstanceMidiRoute(kind, instanceId, { portId = '*', portName = 'All Inputs', channel = 'all' } = {}) {
  const bucket = kind === 'output' ? state.midiOutputs : state.midiInputs;
  bucket[instanceId] = { portId: String(portId || '*'), portName: String(portName || 'All'), channel };
}

export function setInstanceAudioPair(kind, instanceId, channelPair = [0, 1]) {
  const pair = Array.isArray(channelPair) && channelPair.length === 2 ? [Number(channelPair[0]) || 0, Number(channelPair[1]) || 1] : [0, 1];
  const bucket = kind === 'input' ? state.audioInputs : state.audioOutputs;
  bucket[instanceId] = { channelPair: pair, label: `${pair[0] + 1}-${pair[1] + 1}` };
}

export function setSurfaceRoute(surfaceId, { target = 'all', channel = 0 } = {}) {
  state.surfaces[surfaceId] = { target: String(target || 'all'), channel: Math.max(0, Math.min(15, Number(channel) || 0)) };
}

export function mountAbdmRoutingStore() {
  (window.__abdmSurfaces ??= {}).routing = {
    exportState: () => clone(state),
    importState: (incoming) => {
      const base = createEmptyRouting();
      if (!incoming || typeof incoming !== 'object') {
        state = base;
        return;
      }
      state = {
        midiInputs: incoming.midiInputs && typeof incoming.midiInputs === 'object' ? clone(incoming.midiInputs) : {},
        midiOutputs: incoming.midiOutputs && typeof incoming.midiOutputs === 'object' ? clone(incoming.midiOutputs) : {},
        audioInputs: incoming.audioInputs && typeof incoming.audioInputs === 'object' ? clone(incoming.audioInputs) : {},
        audioOutputs: incoming.audioOutputs && typeof incoming.audioOutputs === 'object' ? clone(incoming.audioOutputs) : {},
        surfaces: { ...base.surfaces, ...(incoming.surfaces && typeof incoming.surfaces === 'object' ? clone(incoming.surfaces) : {}) },
      };
    },
  };
  return window.__abdmSurfaces.routing;
}
