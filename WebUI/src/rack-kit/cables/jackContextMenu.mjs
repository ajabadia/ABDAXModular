/* Menu contextual con boton derecho sobre jacks y cables. */

import { getCableSignalColor } from './cableConstants.mjs';
import { t } from '../../i18n/abdmI18n.mjs';

export function bindJackContextMenu(manager) {
    const host = manager?.rackWrap;
    if (!host) return () => {};

    let menu = null;
    const close = () => {
        if (menu) { menu.remove(); menu = null; }
        document.removeEventListener('pointerdown', onOutside, true);
        document.removeEventListener('keydown', onKey);
    };
    const onOutside = (e) => { if (menu && !menu.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };

    const onContextMenu = (e) => {
        const jack = e.target?.closest?.('[data-jack-id]');
        const cableEl = !jack ? e.target?.closest?.('[data-cable-id]') : null;
        if (!jack && !cableEl) return;
        e.preventDefault();
        e.stopPropagation();
        close();

        const jackId = jack?.dataset.jackId;
        const cableId = cableEl?.dataset.cableId;
        const conns = jackId
            ? [...manager.cables.values()].filter(c => c.fromId === jackId || c.toId === jackId)
            : [...manager.cables.values()].filter(c => c.id === cableId);

        menu = document.createElement('div');
        menu.className = 'abdm-ctx-menu';
        menu.style.cssText = `position:fixed;left:${e.clientX}px;top:${e.clientY}px;z-index:9999;min-width:190px;padding:4px;border-radius:6px;background:var(--mod-panel,var(--wf-surface,#181c22));border:1px solid var(--mod-border,var(--wf-border,#333));box-shadow:0 8px 24px rgba(0,0,0,0.45);font-size:12px;color:var(--mod-text,#e6edf3);`;

        const title = document.createElement('div');
        title.textContent = jackId || (conns[0] ? `${conns[0].fromId} -> ${conns[0].toId}` : 'Cable');
        title.style.cssText = 'padding:4px 8px;opacity:0.65;font-size:11px;border-bottom:1px solid var(--mod-border,rgba(255,255,255,0.1));margin-bottom:4px;';
        menu.appendChild(title);

        const addBtn = (label, onClick) => {
            const item = document.createElement('button');
            item.type = 'button';
            item.textContent = label;
            item.style.cssText = 'display:block;width:100%;text-align:left;padding:6px 8px;border:0;background:transparent;color:inherit;cursor:pointer;border-radius:4px;';
            item.addEventListener('mouseenter', () => { item.style.background = 'var(--wf-hover,rgba(255,255,255,0.08))'; });
            item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
            item.addEventListener('click', () => { onClick(); close(); });
            menu.appendChild(item);
        };

        if (!conns.length) {
            const empty = document.createElement('div');
            empty.textContent = t('ctx.noConns');
            empty.style.cssText = 'padding:6px 8px;opacity:0.5;';
            menu.appendChild(empty);
        } else {
            for (const c of conns) {
                addBtn(t('ctx.disconnect', { from: c.fromId, to: c.toId }), () => manager.disconnectCable(c.id));
            }
            if (conns.length > 1) {
                addBtn(t('ctx.disconnectAll', { count: conns.length }), () => {
                    for (const c of conns) manager.disconnectCable(c.id);
                });
            }
            const targetCable = conns[0];
            const portType = manager.portTypes.get(targetCable.fromId) || 'audio';
            const baseColor = getCableSignalColor(portType);
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;gap:4px;padding:4px 8px;border-top:1px solid var(--mod-border,rgba(255,255,255,0.1));margin-top:4px;';
            for (const [label, col] of [
                [t('ctx.toneLight'), `color-mix(in srgb, ${baseColor} 65%, white)`],
                [t('ctx.toneNormal'), null],
                [t('ctx.toneDark'), `color-mix(in srgb, ${baseColor} 65%, black)`],
            ]) {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = label;
                b.style.cssText = 'flex:1;padding:3px 6px;border:1px solid var(--mod-border,rgba(255,255,255,0.15));border-radius:4px;background:transparent;color:inherit;cursor:pointer;font-size:11px;';
                b.addEventListener('click', () => {
                    targetCable.color = col;
                    manager.render();
                    manager.onStateChange?.();
                    close();
                });
                row.appendChild(b);
            }
            menu.appendChild(row);
            const isHidden = manager.hiddenTypes.has(portType);
            addBtn(t(isHidden ? 'ctx.showSignal' : 'ctx.hideSignal', { type: portType }), () => {
                if (isHidden) manager.hiddenTypes.delete(portType);
                else manager.hiddenTypes.add(portType);
                manager.render();
            });
        }

        document.body.appendChild(menu);
        document.addEventListener('pointerdown', onOutside, true);
        document.addEventListener('keydown', onKey);
    };

    host.addEventListener('contextmenu', onContextMenu);
    return () => { close(); host.removeEventListener('contextmenu', onContextMenu); };
}
