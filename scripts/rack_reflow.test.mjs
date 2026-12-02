import test from 'node:test';
import assert from 'node:assert/strict';
import { reflowRows, MIN_HP_PER_ROW } from '../WebUI/src/preview/rackReflow.mjs';

const HP = 15;

test('reflow: menos HP que la fila -> una sola fila', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8 },
        { instanceId: 'b', moduleId: 'vcf', hp: 10 },
    ];
    const rows = reflowRows(instances, 24 * HP, 380, 16);
    assert.equal(rows.length, 1, 'debe ser una fila');
    assert.equal(rows[0].row, 0);
    assert.equal(rows[0].instances.length, 2);
});

test('reflow: excede el ancho -> dos filas', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8 },
        { instanceId: 'b', moduleId: 'vcf', hp: 10 },
        { instanceId: 'c', moduleId: 'vca', hp: 8 },
        { instanceId: 'd', moduleId: 'adsr', hp: 8 },
    ];
    // 40 HP = 600px; 34 HP cabe -> 1 fila. Usamos menos ancho.
    const rows = reflowRows(instances, 28 * HP, 380, 16);
    assert.ok(rows.length >= 2, `debe ser al menos 2 filas, got ${rows.length}`);
    let total = 0;
    for (const r of rows) {
        for (const inst of r.instances) total += inst.hp;
    }
    assert.equal(total, 34, 'todos los modulos deben estar asignados');
});

test('reflow: minimo razonable de HP por fila', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8 },
        { instanceId: 'b', moduleId: 'vca', hp: 8 },
    ];
    const rows = reflowRows(instances, 16 * HP, 380, 16);
    assert.ok(rows.length >= 1);
    for (const r of rows) {
        const used = r.instances.reduce((a, i) => a + i.hp, 0);
        assert.ok(used <= 24 || rows.length === 1,
            `fila ${r.row} excede minimo con ${used} HP en ${rows.length} filas`);
    }
});

test('reflow: todos los modulos asignados sin importar el ancho', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'midi_cv', hp: 8 },
        { instanceId: 'b', moduleId: 'vco', hp: 10 },
        { instanceId: 'c', moduleId: 'mixer', hp: 8 },
        { instanceId: 'd', moduleId: 'vcf', hp: 10 },
        { instanceId: 'e', moduleId: 'adsr', hp: 8 },
        { instanceId: 'f', moduleId: 'vca', hp: 8 },
        { instanceId: 'g', moduleId: 'vu_scope', hp: 8 },
    ];
    const wide = reflowRows(instances, 120 * HP, 380, 16);
    assert.equal(wide.length, 1, 'ancho suficiente -> una fila');
    assert.equal(wide[0].instances.length, 7);

    const narrow = reflowRows(instances, 30 * HP, 380, 16);
    assert.ok(narrow.length >= 2, 'ancho reducido -> multiple filas');
    let count = 0;
    for (const r of narrow) count += r.instances.length;
    assert.equal(count, 7, 'todos los modulos en filas estrechas');
});

test('reflow: un modulo pinned se queda solo en su fila aunque quepan los demas', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8, pinned: true },
        { instanceId: 'b', moduleId: 'vcf', hp: 10 },
    ];
    const rows = reflowRows(instances, 99 * HP, 380, 16);
    assert.ok(rows.length >= 2, 'el pinned debe forzar al menos 2 filas');
    const pinnedRow = rows.find((r) => r.instances.some((i) => i.pinned));
    assert.ok(pinnedRow, 'existe una fila con el modulo pinned');
    assert.equal(pinnedRow.instances.length, 1, 'la fila pinned solo tiene ese modulo');
    assert.equal(pinnedRow.instances[0].instanceId, 'a');
});

test('computeRowGeometry: panel ciego calculado correctamente', async () => {
    const mod = await import('../WebUI/src/preview/rackReflow.mjs');
    const geo = mod.computeRowGeometry(84, 50, 16);
    assert.equal(geo.rowWidthHp, 84);
    assert.equal(geo.usedHp, 50);
    assert.equal(geo.freeHp, 34);
    assert.equal(geo.railHeightPx, 16);
});

test('reflow: inst.pinned fuerza una fila propia y corta el flujo', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8 },
        { instanceId: 'p', moduleId: 'vcf', hp: 10, pinned: true },
        { instanceId: 'b', moduleId: 'vca', hp: 8 },
    ];
    const rows = reflowRows(instances, 99 * HP, 380, 16);
    assert.ok(rows.length >= 2, `debe ser al menos 2 filas, got ${rows.length}`);

    const pinnedRow = rows.find((r) => r.instances.some((i) => i.pinned));
    assert.ok(pinnedRow, 'debe haber una fila con el modulo pinned');
    assert.equal(pinnedRow.instances.length, 1, 'la fila pinned solo contiene ese modulo');
    assert.equal(pinnedRow.instances[0].instanceId, 'p');

    const others = rows.filter((r) => !r.instances.some((i) => i.pinned));
    let totalOthers = 0;
    for (const r of others) {
        for (const i of r.instances) totalOthers += i.hp;
    }
    assert.equal(totalOthers, 16, 'los no pinned deben repartirse en las filas restantes');
    assert.equal(rows.reduce((acc, r) => acc + r.instances.length, 0), 3, 'todos los modulos estan asignados');
});

test('reflow: multiples pinned se aislan cada uno en su propia fila', () => {
    const instances = [
        { instanceId: 'a', moduleId: 'vco', hp: 8, pinned: true },
        { instanceId: 'p', moduleId: 'vcf', hp: 10, pinned: true },
        { instanceId: 'b', moduleId: 'vca', hp: 8 },
    ];
    const rows = reflowRows(instances, 99 * HP, 380, 16);
    assert.ok(rows.length >= 3, `debe ser al menos 3 filas, got ${rows.length}`);
    const pinnedRows = rows.filter((r) => r.instances.some((i) => i.pinned));
    assert.equal(pinnedRows.length, 2, 'cada pinned obtiene su propia fila');
    for (const r of pinnedRows) {
        assert.equal(r.instances.length, 1, 'una fila pinned solo tiene un modulo');
    }
});

test('archivo bajo 200 lineas, LF, sin BOM, sin emojis', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = path.join(here, '..', 'WebUI', 'src', 'preview', 'rackReflow.mjs');
    const buf = fs.readFileSync(src);
    assert.equal(buf[0] === 0xef, false, 'BOM detectado');
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, 'CRLF detectado');
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `lineas: ${lines}`);
    assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(text), 'emoji detectado');
});
