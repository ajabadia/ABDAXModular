/* Interaccion con cables: arrastrar desde out a in (o viceversa),
   desconectar con clic/doble clic, normalled con toggle, tecla H.
   Maxima 1 cable por entrada (reemplaza o bloquea); fan-out libre desde cualquier salida. */

import { CABLE_PHYSICS, CABLE_INTERACTION } from './cableConstants.mjs';
import { computeCablePath } from './cableRenderer.mjs';

export class CableInteraction {
    constructor(options = {}) {
        this.manager = options.manager;
        this.rackWrap = options.rackWrap;
        this.svg = options.svg;
        this.cableStates = new Map();
        this.pendingDrag = null;
        this.previewPath = null;
        this.listeners = [];
    }

    attach() {
        if (!this.rackWrap) return;
        this.rackWrap.addEventListener('pointerdown', (e) => this.onPointerDown(e));
        this.rackWrap.addEventListener('pointermove', (e) => this.onPointerMove(e));
        this.rackWrap.addEventListener('pointerup', (e) => this.onPointerUp(e));
        this.rackWrap.addEventListener('pointerleave', () => this.cancelDrag());
        this.rackWrap.addEventListener('dblclick', (e) => this.onDoubleClick(e));
        if (this.svg) {
            this.svg.addEventListener('pointerdown', (e) => this.selectCableAtPointer(e));
        }
        this.addEventListener('keydown', (e) => this.onKeyDown(e));
    }

    detach() {
        for (const { el, type, handler } of this.listeners) {
            el.removeEventListener(type, handler);
        }
        this.listeners = [];
    }

    addEventListener(type, handler) {
        document.addEventListener(type, handler);
        this.listeners.push({ el: document, type, handler });
    }

    onKeyDown(e) {
        if (e.key === 'h' || e.key === 'H') {
            if (!['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) {
                this.manager?.toggleCables();
            }
        }
        if (e.key === 'Delete' || e.key === 'Backspace') {
            if (this.manager?.selectedCable != null) {
                this.manager.disconnectCable(this.manager.selectedCable);
            }
        }
    }

    onPointerDown(e) {
        const socket = e.target.closest('[data-jack-id]');
        if (!socket) return;

        const jackId = socket.getAttribute('data-jack-id');
        const direction = socket.getAttribute('data-jack-direction') || 'in';
        const portType = socket.getAttribute('data-port-type') || 'audio';

        this.pendingDrag = {
            socket,
            jackId,
            direction,
            portType,
            startX: e.clientX,
            startY: e.clientY,
            startPos: this.getJackCenter(socket),
            moved: false,
        };
    }

    onDoubleClick(e) {
        const socket = e.target.closest('[data-jack-id]');
        if (!socket) return;
        const jackId = socket.getAttribute('data-jack-id');
        if (socket.getAttribute('data-jack-direction') === 'in') {
            this.manager?.removeCableByTo(jackId);
        }
    }

    onPointerMove(e) {
        if (!this.pendingDrag) return;

        const dx = e.clientX - this.pendingDrag.startX;
        const dy = e.clientY - this.pendingDrag.startY;
        if (!this.pendingDrag.moved && Math.hypot(dx, dy) < CABLE_INTERACTION.MIN_DRAG_DISTANCE) return;

        const local = this.getLocalPoint(e);
        if (!this.pendingDrag.moved) {
            this.pendingDrag.moved = true;
            this.previewPath = this.createPreviewPath(this.pendingDrag.startPos.x, this.pendingDrag.startPos.y, local.x, local.y);
        }

        this.updatePreviewPath(this.previewPath, this.pendingDrag.startPos.x, this.pendingDrag.startPos.y, local.x, local.y);
        this.highlightTargets(e.clientX, e.clientY, this.pendingDrag);
    }

    onPointerUp(e) {
        if (!this.pendingDrag) return;
        const target = e.target.closest('[data-jack-id]') || this.rackWrap.querySelector('[data-jack-id].target-highlight');
        if (this.pendingDrag.moved && target) {
            const targetId = target.getAttribute('data-jack-id');
            const targetDir = target.getAttribute('data-jack-direction') || 'in';

            if (this.pendingDrag.direction === 'out' && targetDir === 'in') {
                this.manager?.createCable(this.pendingDrag.jackId, targetId);
            } else if (this.pendingDrag.direction === 'in' && targetDir === 'out') {
                this.manager?.createCable(targetId, this.pendingDrag.jackId);
            }
        }

        this.cancelDrag();
    }

    selectCableAtPointer(e) {
        const path = e.target.closest('.cable-path');
        if (!path) return;
        const cableId = path.getAttribute('data-cable-id') || null;
        this.manager?.selectCable(cableId);
    }

    getLocalPoint(e) {
        const hostRect = this.rackWrap.getBoundingClientRect();
        return { x: e.clientX - hostRect.left, y: e.clientY - hostRect.top };
    }

    getJackCenter(socket) {
        const rect = socket.getBoundingClientRect();
        const hostRect = this.rackWrap.getBoundingClientRect();
        return {
            x: rect.left - hostRect.left + rect.width / 2,
            y: rect.top - hostRect.top + rect.height / 2,
        };
    }

    createPreviewPath(x1, y1, x2, y2) {
        if (!this.svg) return null;
        const path = this.svg.querySelector('.cable-drag-preview');
        if (path) {
            path.remove();
        }
        const newPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        newPath.setAttribute('class', 'cable-drag-preview');
        newPath.setAttribute('stroke', 'var(--sig-cv)');
        newPath.setAttribute('stroke-width', '3');
        newPath.setAttribute('fill', 'none');
        newPath.setAttribute('stroke-dasharray', '8 4');
        this.svg.appendChild(newPath);
        return newPath;
    }

    updatePreviewPath(path, x1, y1, x2, y2) {
        if (!path) return;
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = Math.min(CABLE_PHYSICS.MAX_SAG, CABLE_PHYSICS.BASE_SAG + dist * CABLE_PHYSICS.SAG_FACTOR * 0.5);
        path.setAttribute('d', computeCablePath(x1, y1, x2, y2, sag));
    }

    highlightTargets(cx, cy, drag) {
        const jacks = this.rackWrap.querySelectorAll('[data-jack-id]');
        for (const jack of jacks) {
            jack.classList.remove('target-highlight');
            const dir = jack.getAttribute('data-jack-direction') || 'in';
            const compatible = (drag.direction === 'out' && dir === 'in') || (drag.direction === 'in' && dir === 'out');
            if (compatible && this.isNearJack(jack, cx, cy)) {
                jack.classList.add('target-highlight');
            }
        }
    }

    isNearJack(jack, cx, cy) {
        const rect = jack.getBoundingClientRect();
        const jx = rect.left + rect.width / 2;
        const jy = rect.top + rect.height / 2;
        return Math.hypot(jx - cx, jy - cy) < 30;
    }

    cancelDrag() {
        if (this.previewPath) {
            this.previewPath.remove();
            this.previewPath = null;
        }
        if (this.pendingDrag) {
            this.pendingDrag.socket?.classList.remove('drag-active');
            this.pendingDrag = null;
        }
        this.clearHighlights();
    }

    clearHighlights() {
        this.rackWrap.querySelectorAll('.target-highlight').forEach((el) => el.classList.remove('target-highlight'));
    }
}
