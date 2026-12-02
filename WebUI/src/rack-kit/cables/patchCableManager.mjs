/* =====================================================================
   Gestor principal de cables para ABDAXModular.
   Reglas:
   - Max 1 cable por entrada (reemplaza al existente si se suelta un
     nuevo cable sobre una entrada ocupada; bloquea si es normalled
     y no se pasa la opcion de forzar).
   - Fan-out libre desde cualquier salida (multiples cables por out).
   - Normalled verdaderos: linea discontinua, ocultables, sustituidos
     automaticamente si el usuario enchufa un cable manual en esa entrada.
   - Tecla H para alternar visibilidad de todos los cables.
   ===================================================================== */

import { JackRegistry } from './jackRegistry.mjs';
import { CableInteraction } from './cableInteraction.mjs';
import { renderCablePath, updateCablePositions, getSag } from './cableRenderer.mjs';
import { CABLE_PHYSICS, CABLE_INTERACTION } from './cableConstants.mjs';

export class PatchCableManager {
    constructor(opts = {}) {
        this.svg = opts.svg;
        this.rackWrap = opts.rackWrap;
        this.cables = new Map();
        this.normalled = new Map();
        this.portTypes = new Map();
        this.jackRegistry = new JackRegistry();
        this.cablesHidden = false;
        this.showNormalled = true;
        this.selectedCable = null;
        this.onStateChange = opts.onStateChange || (() => {});
        this.interaction = new CableInteraction({
            manager: this,
            rackWrap: this.rackWrap,
            svg: this.svg,
        });
    }

    loadInitialState(cables, portTypesByJackId) {
        this.cables.clear();
        this.normalled.clear();
        this.portTypes = new Map(portTypesByJackId);
        for (const c of cables) {
            this.addCable(c.from.instance, c.from.port, c.to.instance, c.to.port,
                c.color || null, Boolean(c.normalled));
        }
    }

    createCable(fromId, toId, color = null) {
        const [fromInstance, ...fromRest] = String(fromId).split('.');
        const [toInstance, ...toRest] = String(toId).split('.');
        if (!fromInstance || !fromRest.length || !toInstance || !toRest.length) return false;
        return this.addCable(fromInstance, fromRest.join('.'), toInstance, toRest.join('.'), color, false);
    }

    addCable(fromInstance, fromPort, toInstance, toPort, color = null, normalled = false) {
        const fromId = `${fromInstance}.${fromPort}`;
        const toId = `${toInstance}.${toPort}`;

        // Regla: max 1 cable por entrada. El cable manual sustituye al existente
        // (incluidos normalled); un normalled no sobrescribe un cable manual.
        const existing = this.findCableByTo(toId);
        if (existing) {
            if (normalled && !existing.normalled) {
                return false;
            }
            this.removeCableByTo(toId);
        }

        const cable = {
            from: { instance: fromInstance, port: fromPort },
            to: { instance: toInstance, port: toPort },
            fromId,
            toId,
            color,
            normalled,
            id: `${fromId}->${toId}`,
        };
        this.cables.set(cable.id, cable);
        if (normalled) this.normalled.set(toId, cable);

        this.onStateChange();
        return cable;
    }

    markNormalledForInput(toId, cable) {
        this.normalled.set(toId, cable);
    }

    removeCableByTo(toId) {
        for (const [id, cable] of this.cables) {
            if (cable.toId === toId) {
                this.cables.delete(id);
                this.normalled.delete(toId);
                this.onStateChange();
                return cable;
            }
        }
        return null;
    }

    findCableByTo(toId) {
        for (const cable of this.cables.values()) {
            if (cable.toId === toId) return cable;
        }
        return null;
    }

    findCableByFrom(fromId) {
        const results = [];
        for (const cable of this.cables.values()) {
            if (cable.fromId === fromId) results.push(cable);
        }
        return results;
    }

    disconnectCable(cableId) {
        this.cables.delete(cableId);
        if (this.selectedCable === cableId) this.selectedCable = null;
        this.onStateChange();
    }

    selectCable(cableId) {
        this.selectedCable = cableId ?? null;
        this.onStateChange();
    }

    toggleCables() {
        this.cablesHidden = !this.cablesHidden;
        this.onStateChange();
        return this.cablesHidden;
    }

    setShowNormalled(show) {
        this.showNormalled = show;
        this.onStateChange();
    }

    render(svg = this.svg, rackWrap = this.rackWrap) {
        if (!svg || !rackWrap) return;
        const hostRect = rackWrap.getBoundingClientRect();
        svg.setAttribute('viewBox', `0 0 ${Math.max(1, Math.round(hostRect.width))} ${Math.max(1, Math.round(hostRect.height))}`);
        svg.replaceChildren();

        if (this.cablesHidden) return;

        const positions = this.jackRegistry.getPositionsByIds(
            [...this.cables.values()].flatMap(c => [c.fromId, c.toId]),
            rackWrap
        );

        for (const cable of this.cables.values()) {
            const fromPos = positions[cable.fromId];
            const toPos = positions[cable.toId];
            if (!fromPos || !toPos) continue;

            const sag = getSag(Math.hypot(toPos.x - fromPos.x, toPos.y - fromPos.y));
            const cableColor = cable.color || null;
            const portType = this.portTypes.get(cable.fromId) || 'audio';

            if (cable.normalled && !this.showNormalled) continue;

            const { path } = renderCablePath(svg, fromPos.x, fromPos.y, toPos.x, toPos.y,
                portType, cableColor, cable.normalled, sag);
            path.setAttribute('data-cable-id', cable.id);
            if (this.selectedCable === cable.id) {
                path.setAttribute('stroke-width', String(CABLE_PHYSICS.STROKE_WIDTH + 2));
                path.classList.add('cable-path--selected');
            }
        }
    }

    attach() {
        this.interaction.attach();
    }

    detach() {
        this.interaction.detach();
    }

    getCableCount() {
        return this.cables.size;
    }

    get cablesArray() {
        return [...this.cables.values()];
    }
}
