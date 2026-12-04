/* Reflow responsive de filas 3U (< 100 lineas). Soporta inst.pinned, inst.targetRow y inst.lockedRow/lockedCol. */
const HP_PER_PIXEL = 15;
export const MIN_HP_PER_ROW = 24;
export const MAX_ROWS = 8;

const hasExplicitRows = (list) => list.some((m) => m.targetRow != null || (m.locked && m.lockedRow != null));

const reflowWithExplicit = (instances, hpPerRow) => {
    const rowMap = new Map();
    const used = new Map();
    const order = new Map(instances.map((m, i) => [m, i]));
    const ensure = (r) => {
        if (!rowMap.has(r)) { rowMap.set(r, []); used.set(r, 0); }
        return rowMap.get(r);
    };
    const lockedList = [], targetList = [], free = [];
    for (const inst of instances) {
        if (inst.locked && inst.lockedRow != null) {
            const r = Math.max(0, Math.min(MAX_ROWS - 1, Number(inst.lockedRow)));
            lockedList.push({ inst, r, col: Math.max(0, Number(inst.lockedCol ?? 0)) });
            used.set(r, (used.get(r) || 0) + (inst.hp || 8));
        } else if (inst.targetRow != null) {
            targetList.push({ inst, r: Math.max(0, Math.min(MAX_ROWS - 1, Number(inst.targetRow))) });
        } else {
            free.push(inst);
        }
    }
    for (const { inst, r } of targetList) {
        ensure(r).push(inst);
        used.set(r, (used.get(r) || 0) + (inst.hp || 8));
    }
    let cur = 0;
    for (const inst of free) {
        const hp = inst.hp || 8;
        while (cur < MAX_ROWS - 1 && (used.get(cur) || 0) > 0 && (used.get(cur) || 0) + hp > hpPerRow) cur++;
        ensure(cur).push(inst);
        used.set(cur, (used.get(cur) || 0) + hp);
    }
    for (const list of rowMap.values()) list.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
    lockedList.sort((a, b) => a.col - b.col);
    for (const { inst, r, col } of lockedList) {
        const row = ensure(r);
        row.splice(Math.min(col, row.length), 0, inst);
    }
    return [...rowMap.entries()].sort((a, b) => a[0] - b[0]).map(([row, list]) => ({ row, instances: list })).slice(0, MAX_ROWS);
};

export const reflowRows = (instances, availableWidthPx) => {
    const usableWidth = Math.max(0, availableWidthPx);
    const hpPerRow = Math.max(MIN_HP_PER_ROW, Math.floor(usableWidth / HP_PER_PIXEL));
    if (hasExplicitRows(instances)) return reflowWithExplicit(instances, hpPerRow);

    const totalHp = instances.reduce((acc, inst) => acc + (inst.hp || 8), 0);
    if (totalHp <= hpPerRow && instances.every((inst) => !inst.pinned)) {
        return [{ row: 0, instances: [...instances] }];
    }
    const rows = [];
    let currentRow = 0, accumulated = 0, rowInstances = [];
    const flushRow = () => {
        if (rowInstances.length > 0) rows.push({ row: currentRow, instances: rowInstances });
        currentRow++; rowInstances = []; accumulated = 0;
    };
    for (const inst of instances) {
        const instHp = inst.hp || 8;
        if (inst.pinned) {
            if (rowInstances.length > 0) flushRow();
            rows.push({ row: currentRow++, instances: [inst] });
            rowInstances = []; accumulated = 0;
            continue;
        }
        if (accumulated + instHp > hpPerRow && rowInstances.length > 0) flushRow();
        rowInstances.push(inst);
        accumulated += instHp;
    }
    if (rowInstances.length > 0) rows.push({ row: currentRow, instances: rowInstances });
    return rows.slice(0, MAX_ROWS);
};

export const computeRowGeometry = (rowWidthHp, usedHp, railHeightPx) => ({
    rowWidthHp, usedHp, freeHp: Math.max(0, rowWidthHp - usedHp), railHeightPx,
});
