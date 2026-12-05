/* Arrastre de cables con modificador: mover o clonar la punta ya conectada a una entrada.
   Subclase de la CableInteraction de ABDShared: hereda preview, resaltado, cancelacion y medidas,
   y solo anade el gesto. `app.mjs` la instala sustituyendo `cableManager.interaction` antes de
   `attach()`, asi que es la unica que escucha y el arrastre normal sigue por `super`.
   Ctrl/Meta + arrastrar desde una entrada conectada (o desde un cable): mueve esa punta a otra
   entrada conservando el origen. Shift + arrastrar: clona el cable y deja la original intacta.
   Cada gesto deja una sola entrada en HistoryManager; audioCtrl.syncRack() llega por onStateChange. */

import { CableInteraction } from '../../../../../ABDShared/Components/PatchCables/cableInteraction.js';
import { CABLE_INTERACTION } from './cableConstants.mjs';

const LABELS = { move: 'mover cable', clone: 'clonar cable' };

export class ModifierCableInteraction extends CableInteraction {
  /** Cable manual (no normalled) asociado al jack de entrada o al `<path data-cable-id>` pulsado. */
  cableAt(e) {
    const socket = e.target?.closest?.('[data-jack-id]');
    if (socket) {
      if ((socket.getAttribute('data-jack-direction') || 'in') !== 'in') return null;
      return this.usableCable(this.manager?.findCableByTo?.(socket.getAttribute('data-jack-id')));
    }
    const path = e.target?.closest?.('.cable-path');
    if (!path) return null;
    return this.usableCable(this.manager?.cables?.get?.(path.getAttribute('data-cable-id')));
  }

  usableCable(cable) {
    return cable && !cable.normalled ? cable : null;
  }

  jackEl(jackId) {
    if (!jackId || !this.rackWrap?.querySelectorAll) return null;
    for (const el of this.rackWrap.querySelectorAll('[data-jack-id]')) {
      if (el.getAttribute('data-jack-id') === jackId) return el;
    }
    return null;
  }

  /** syncUi repinta el svg entero: el preview se recrea si el render se lo ha llevado por delante. */
  revivePreview(drag) {
    if (this.previewPath?.isConnected) return;
    this.previewPath = this.createPreviewPath(drag.startPos.x, drag.startPos.y, drag.startPos.x, drag.startPos.y);
  }

  onPointerDown(e) {
    if ((e.button ?? 0) === 0 && (e.ctrlKey || e.metaKey || e.shiftKey)) {
      const cable = this.cableAt(e);
      if (cable) {
        const sourceEl = this.jackEl(cable.fromId);
        this.pendingDrag = {
          socket: sourceEl, jackId: cable.toId, direction: 'out', portType: 'audio',
          mode: e.shiftKey ? 'clone' : 'move',
          cable, fromId: cable.fromId, color: cable.color ?? null,
          startX: e.clientX, startY: e.clientY,
          startPos: sourceEl ? this.getJackCenter(sourceEl) : this.getLocalPoint(e),
          moved: false, detached: false,
        };
        return;
      }
    }
    super.onPointerDown(e);
  }

  onPointerMove(e) {
    const drag = this.pendingDrag;
    if (!drag?.mode) return super.onPointerMove(e);
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < CABLE_INTERACTION.MIN_DRAG_DISTANCE) return;
      drag.moved = true;
      // El cable movido se suelta de su entrada solo cuando el arrastre ya es real (no en un clic).
      if (drag.mode === 'move') { this.manager.disconnectCable(drag.cable.id); drag.detached = true; }
    }
    this.revivePreview(drag);
    const local = this.getLocalPoint(e);
    this.updatePreviewPath(this.previewPath, drag.startPos.x, drag.startPos.y, local.x, local.y);
    this.highlightTargets(e.clientX, e.clientY, drag);
  }

  onPointerUp(e) {
    const drag = this.pendingDrag;
    if (!drag?.mode) return super.onPointerUp(e);
    const target = e.target?.closest?.('[data-jack-id]') || this.rackWrap.querySelector('[data-jack-id].target-highlight');
    this.cancelDrag();
    if (!drag.moved) return;
    const targetId = (target?.getAttribute('data-jack-direction') || 'in') === 'in' ? target?.getAttribute('data-jack-id') : null;
    const made = targetId ? this.manager.createCable(drag.fromId, targetId, drag.color) : null;
    // Soltado fuera de un jack: el cable movido vuelve a su entrada original en vez de perderse.
    if (!made && drag.detached) this.manager.createCable(drag.cable.fromId, drag.cable.toId, drag.color);
    if (made) this.rackWrap.__abdmPushHistory?.(LABELS[drag.mode] ?? LABELS.move);
  }
}
