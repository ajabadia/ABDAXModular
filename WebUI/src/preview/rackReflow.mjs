/* =====================================================================
   Reflow responsive de filas 3U.
   Calcula cuantos HP entran en el ancho disponible y reparte las
   instancias de modulo en N filas homogeneas. Una instancia con
   inst.pinned = true fuerza un corte de fila antes y despues de ella,
   asi permanecen aisladas en su propia fila mientras el resto se
   reparte en filas adicionales.
   ===================================================================== */

const HP_PER_PIXEL = 15;

export const MIN_HP_PER_ROW = 24;
export const MAX_ROWS = 8;

export const reflowRows = (
    instances,
    availableWidthPx,
    rowHeightPx,
    railHeightPx,
) => {
    const usableWidth = Math.max(0, availableWidthPx);
    const hpPerRow = Math.max(MIN_HP_PER_ROW, Math.floor(usableWidth / HP_PER_PIXEL));
    const totalHp = instances.reduce((acc, inst) => acc + (inst.hp || 8), 0);

    if (totalHp <= hpPerRow && instances.every((inst) => !inst.pinned)) {
        return [{ row: 0, instances: [...instances] }];
    }

    const rows = [];
    let currentRow = 0;
    let accumulated = 0;
    let rowInstances = [];

    const flushRow = () => {
        if (rowInstances.length > 0) {
            rows.push({ row: currentRow, instances: rowInstances });
        }
        currentRow++;
        rowInstances = [];
        accumulated = 0;
    };

    for (const inst of instances) {
        const instHp = inst.hp || 8;

        if (inst.pinned) {
            if (rowInstances.length > 0) flushRow();

            rows.push({ row: currentRow, instances: [inst] });
            currentRow++;
            rowInstances = [];
            accumulated = 0;
            continue;
        }

        if (accumulated + instHp > hpPerRow && rowInstances.length > 0) {
            flushRow();
        }

        rowInstances.push(inst);
        accumulated += instHp;
    }

    if (rowInstances.length > 0) {
        rows.push({ row: currentRow, instances: rowInstances });
    }

    return rows.slice(0, MAX_ROWS);
};

export const computeRowGeometry = (
    rowWidthHp,
    usedHp,
    railHeightPx,
) => {
    const freeHp = Math.max(0, rowWidthHp - usedHp);
    return {
        rowWidthHp,
        usedHp,
        freeHp,
        railHeightPx,
    };
};
