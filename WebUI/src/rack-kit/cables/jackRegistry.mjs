/* =====================================================================
   Registro de puertos (jacks) de los modulos en el DOM.
   Recopila las coordenadas de cada jack para el dibujo de cables.
   ===================================================================== */

export class JackRegistry {
    constructor() {
        this.jacks = new Map();
    }

    refresh(rackWrap) {
        this.jacks.clear();
        if (!rackWrap) return;

        const hostRect = rackWrap.getBoundingClientRect();
        const jackEls = rackWrap.querySelectorAll('[data-jack-id]');

        for (const el of jackEls) {
            const id = el.getAttribute('data-jack-id');
            const rect = el.getBoundingClientRect();
            this.jacks.set(id, {
                id,
                el,
                x: rect.left - hostRect.left + rect.width / 2,
                y: rect.top - hostRect.top + rect.height / 2,
            });
        }
    }

    get(id) {
        return this.jacks.get(id) || null;
    }

    getAll() {
        return this.jacks;
    }

    getPositionsByIds(ids, rackWrap) {
        const result = {};
        const hostRect = rackWrap.getBoundingClientRect();
        for (const id of ids) {
            const el = rackWrap.querySelector(`[data-jack-id="${CSS.escape(id)}"]`);
            if (el) {
                const rect = el.getBoundingClientRect();
                result[id] = {
                    x: rect.left - hostRect.left + rect.width / 2,
                    y: rect.top - hostRect.top + rect.height / 2,
                };
            }
        }
        return result;
    }
}
