// ABDAXModular - Gestor de historial (undo/redo+coalescing, restauracion
// de modulo+cables, modo A/B Compare). Estilo limpio, estado como strings.

export class HistoryManager {
  constructor(opts = {}) {
    this.maxSteps = Math.max(0, Math.floor(opts.maxSteps ?? 64));
    this.coalesceMs = Math.max(0, opts.coalesceMs ?? 350);
    this.serialize = opts.serialize ?? ((v) => JSON.stringify(v));
    this.deserialize = opts.deserialize ?? ((s) => { const o = JSON.parse(s); return o == null ? {} : o; });
    this.undoStack = [];
    this.redoStack = [];
    this.current = { raw: this.serialize({}), label: 'initial' };
    this.ready = false;
    this.compareA = this.current.raw;
    this.compareB = null;
    this.activeSlot = 'A';
    this.lastKey = null;
    this.lastTime = Number.NEGATIVE_INFINITY;
  }

  init(state) {
    this.current = { raw: this.serialize(state), label: 'initial' };
    this.undoStack = [];
    this.redoStack = [];
    this.compareA = this.current.raw;
    this.compareB = null;
    this.activeSlot = 'A';
    this.ready = true;
    this.lastKey = null;
    this.lastTime = Number.NEGATIVE_INFINITY;
  }

  push(state, label = 'change', meta = {}) {
    if (!this.ready) { this.init(state); return true; }
    const raw = this.serialize(state);
    if (raw === this.current.raw) return false;

    const now = meta.nowMs ?? Date.now();
    const key = meta.coalesceKey ?? null;
    if (key && key === this.lastKey && now - this.lastTime <= this.coalesceMs && this.undoStack.length) {
      this.current = { raw, label };
      return true;
    }

    this.undoStack.push(this.current);
    if (this.undoStack.length > this.maxSteps) this.undoStack.shift();
    this.current = { raw, label };
    this.redoStack = [];
    this.lastKey = key;
    this.lastTime = now;
    if (this.activeSlot === 'A') this.compareA = raw;
    else this.compareB = raw;
    return true;
  }

  undo() {
    if (!this.undoStack.length) return null;
    const prev = this.current;
    this.current = this.undoStack.pop();
    this.redoStack.push(prev);
    this.lastKey = null;
    this.lastTime = Number.NEGATIVE_INFINITY;
    return { state: this.deserialize(this.current.raw), label: this.current.label };
  }

  redo() {
    if (!this.redoStack.length) return null;
    const next = this.redoStack.pop();
    if (!next || !next.raw) return null;
    this.undoStack.push(this.current);
    this.current = next;
    this.lastKey = null;
    this.lastTime = Number.NEGATIVE_INFINITY;
    if (this.activeSlot === 'A') this.compareA = this.current.raw;
    else this.compareB = this.current.raw;
    return { state: this.deserialize(this.current.raw), label: this.current.label };
  }

  beginGesture(key) { this.lastKey = key; this.lastTime = Date.now(); }
  commitGesture() { this.lastKey = null; }

  captureSnapshot(state) {
    this.compareA = this.serialize(state);
    this.compareB = null;
    this.activeSlot = 'A';
  }

  switchSlot(slot) {
    if (slot !== 'A' && slot !== 'B') return null;
    const raw = slot === 'A' ? this.compareA : this.compareB;
    if (raw === null || raw === undefined) return null;
    this.activeSlot = slot;
    return { slot, state: this.deserialize(raw) };
  }

  copyAtoB() {
    if (this.compareA === null || this.compareA === undefined) return false;
    this.compareB = this.compareA;
    this.activeSlot = 'B';
    return true;
  }

  /** Captura una instantanea para restaurar un modulo borrado junto con
      sus cables conectados, sin duplicar un modulo que ya siga en rack.modules. */
  /** Captura el modulo + sus cables antes de borrarlo, para restauracion. */
  captureModuleSnapshot(module, cables = []) {
    return { module, cables };
  }

  restoreModuleAndCables(patch, moduleId, snapshot) {
    const existing = patch.rack.modules.find((m) => m.instanceId === moduleId);
    if (existing) return patch;
    const module = snapshot?.module ?? { instanceId: moduleId, moduleId: moduleId, row: 0, hpPos: 0, params: {} };
    const connected = (snapshot?.cables?.length ?? 0) > 0
      ? snapshot.cables
      : patch.cables.filter((c) => c.from.instance === moduleId || c.to.instance === moduleId);
    return {
      ...patch,
      rack: { ...patch.rack, modules: [...patch.rack.modules, module] },
      cables: [...patch.cables, ...connected],
    };
  }

  getStatus() {
    return {
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0,
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
      activeSlot: this.activeSlot,
      hasCompareB: this.compareB !== null && this.compareB !== undefined,
    };
  }
}
