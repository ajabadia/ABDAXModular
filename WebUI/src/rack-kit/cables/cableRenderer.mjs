/* =====================================================================
   Renderizado de cables SVG con bezier colgante (fisica de catenaria
   simplificada). Los colores usan las variables CSS --sig-* del rack.
   ===================================================================== */

import { CABLE_PHYSICS, CABLE_TENSION, getCableSignalColor } from './cableConstants.mjs';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
        node.setAttribute(k, String(v));
    }
    return node;
};

export const getSag = (dist, tension = CABLE_TENSION.DEFAULT) => {
    const base = Math.min(CABLE_PHYSICS.MAX_SAG,
        CABLE_PHYSICS.BASE_SAG + dist * CABLE_PHYSICS.SAG_FACTOR);
    const ratio = CABLE_TENSION.MIN_SAG_RATIO +
        (1 - CABLE_TENSION.MIN_SAG_RATIO) * (1 - tension);
    return base * ratio;
};

export const computeCablePath = (x1, y1, x2, y2, sag, rx = 0, ry = 0) => {
    const drop = Math.max(24, sag * 0.65);
    const midX = (x1 + x2) / 2 + rx;
    const c1x = (x1 + midX) / 2;
    const c1y = y1 + drop + ry;
    const c2x = (x2 + midX) / 2;
    const c2y = y2 + drop + ry;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};

export const renderCablePath = (svg, x1, y1, x2, y2, signalType, color, normalled, sag, flow = false) => {
    const d = computeCablePath(x1, y1, x2, y2, sag);
    const stroke = color || getCableSignalColor(signalType);
    const path = svgEl('path', {
        d,
        class: normalled ? 'cable-path cable-path--normalled' : 'cable-path',
        stroke,
        'stroke-width': CABLE_PHYSICS.STROKE_WIDTH,
        'stroke-linecap': 'round',
        fill: 'none',
    });
    const flowPath = flow ? svgEl('path', {
        d,
        class: 'cable-flow',
        stroke: 'var(--mod-text, #fff)',
        'stroke-width': Math.max(1.5, CABLE_PHYSICS.STROKE_WIDTH - 1.5),
        'stroke-linecap': 'round',
        fill: 'none',
    }) : null;
    const plugA = svgEl('circle', {
        cx: x1.toFixed(1),
        cy: y1.toFixed(1),
        r: CABLE_PHYSICS.PLUG_RADIUS,
        class: 'cable-plug',
        fill: stroke,
        stroke: 'var(--mod-jack-well)',
        'stroke-width': 1.5,
    });
    const plugB = svgEl('circle', {
        cx: x2.toFixed(1),
        cy: y2.toFixed(1),
        r: CABLE_PHYSICS.PLUG_RADIUS,
        class: 'cable-plug',
        fill: stroke,
        stroke: 'var(--mod-jack-well)',
        'stroke-width': 1.5,
    });
    if (flowPath) svg.append(path, flowPath, plugA, plugB);
    else svg.append(path, plugA, plugB);
    return { path, flowPath, plugA, plugB };
};

export const updateCablePositions = (pathEl, plugA, plugB, x1, y1, x2, y2, sag) => {
    pathEl.setAttribute('d', computeCablePath(x1, y1, x2, y2, sag));
    plugA.setAttribute('cx', x1.toFixed(1));
    plugA.setAttribute('cy', y1.toFixed(1));
    plugB.setAttribute('cx', x2.toFixed(1));
    plugB.setAttribute('cy', y2.toFixed(1));
};

export const applyCableRepulsion = (rendered, rackWrap, clientX, clientY) => {
    if (!rackWrap || !rendered.length) return;
    const rect = rackWrap.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    for (const { fromPos, toPos, sag, path, flowPath } of rendered) {
        const dEnds = Math.min(Math.hypot(px - fromPos.x, py - fromPos.y), Math.hypot(px - toPos.x, py - toPos.y));
        let rx = 0, ry = 0;
        if (dEnds > 24 && clientX > -9000) {
            const dx = (fromPos.x + toPos.x) / 2 - px;
            const dy = (fromPos.y + toPos.y) / 2 + sag * 0.45 - py;
            const dist = Math.hypot(dx, dy);
            if (dist > 0.5 && dist < 56) {
                const push = (56 - dist) * 0.85;
                rx = (dx / dist) * push;
                ry = (dy / dist) * push;
            }
        }
        const d = computeCablePath(fromPos.x, fromPos.y, toPos.x, toPos.y, sag, rx, ry);
        path.setAttribute('d', d);
        if (flowPath) flowPath.setAttribute('d', d);
    }
};
