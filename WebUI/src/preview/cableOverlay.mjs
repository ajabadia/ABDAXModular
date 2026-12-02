const SVG_NS = 'http://www.w3.org/2000/svg';

const svgEl = (tag, attrs = {}) => {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    return node;
};

export function renderCables(svg, rackWrap, cables, portTypesByJackId, { showNormalled }) {
    if (!svg || !rackWrap) return;
    const hostRect = rackWrap.getBoundingClientRect();
    const width = Math.max(1, Math.round(hostRect.width));
    const height = Math.max(1, Math.round(hostRect.height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.replaceChildren();

    for (const cable of cables) {
        if (cable.normalled && !showNormalled) continue;
        const fromId = `${cable.from.instance}.${cable.from.port}`;
        const toId = `${cable.to.instance}.${cable.to.port}`;
        const fromEl = rackWrap.querySelector(`[data-jack-id="${CSS.escape(fromId)}"]`);
        const toEl = rackWrap.querySelector(`[data-jack-id="${CSS.escape(toId)}"]`);
        if (!fromEl || !toEl) continue;

        const r1 = fromEl.getBoundingClientRect();
        const r2 = toEl.getBoundingClientRect();
        const x1 = r1.left - hostRect.left + r1.width / 2;
        const y1 = r1.top - hostRect.top + r1.height / 2;
        const x2 = r2.left - hostRect.left + r2.width / 2;
        const y2 = r2.top - hostRect.top + r2.height / 2;
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const sag = Math.min(110, 26 + dist * 0.24);
        const cx = (x1 + x2) / 2;
        const cy = Math.max(y1, y2) + sag;

        const portType = portTypesByJackId.get(fromId) ?? 'audio';
        const stroke = cable.color || `var(--sig-${portType})`;

        const path = svgEl('path', {
            d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
            class: cable.normalled ? 'cable-path cable-path--normalled' : 'cable-path',
            stroke,
        });
        const plugA = svgEl('circle', { cx: x1.toFixed(1), cy: y1.toFixed(1), r: 4.5, class: 'cable-plug', fill: stroke });
        const plugB = svgEl('circle', { cx: x2.toFixed(1), cy: y2.toFixed(1), r: 4.5, class: 'cable-plug', fill: stroke });
        svg.append(path, plugA, plugB);
    }
}
