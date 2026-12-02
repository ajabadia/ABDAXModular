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

export const computeCablePath = (x1, y1, x2, y2, sag) => {
    const cx = (x1 + x2) / 2;
    const cy = Math.max(y1, y2) + sag;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
};

export const renderCablePath = (svg, x1, y1, x2, y2, signalType, color, normalled, sag) => {
    const path = svgEl('path', {
        d: computeCablePath(x1, y1, x2, y2, sag),
        class: normalled ? 'cable-path cable-path--normalled' : 'cable-path',
        stroke: color || getCableSignalColor(signalType),
        'stroke-width': CABLE_PHYSICS.STROKE_WIDTH,
        'stroke-linecap': 'round',
        fill: 'none',
    });
    const plugA = svgEl('circle', {
        cx: x1.toFixed(1),
        cy: y1.toFixed(1),
        r: CABLE_PHYSICS.PLUG_RADIUS,
        class: 'cable-plug',
        fill: color || getCableSignalColor(signalType),
        stroke: 'var(--mod-jack-well)',
        'stroke-width': 1.5,
    });
    const plugB = svgEl('circle', {
        cx: x2.toFixed(1),
        cy: y2.toFixed(1),
        r: CABLE_PHYSICS.PLUG_RADIUS,
        class: 'cable-plug',
        fill: color || getCableSignalColor(signalType),
        stroke: 'var(--mod-jack-well)',
        'stroke-width': 1.5,
    });
    svg.append(path, plugA, plugB);
    return { path, plugA, plugB };
};

export const updateCablePositions = (pathEl, plugA, plugB, x1, y1, x2, y2, sag) => {
    pathEl.setAttribute('d', computeCablePath(x1, y1, x2, y2, sag));
    plugA.setAttribute('cx', x1.toFixed(1));
    plugA.setAttribute('cy', y1.toFixed(1));
    plugB.setAttribute('cx', x2.toFixed(1));
    plugB.setAttribute('cy', y2.toFixed(1));
};
