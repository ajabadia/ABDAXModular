import test from 'node:test';
import assert from 'node:assert/strict';
import { PatchCableManager } from '../WebUI/src/rack-kit/cables/patchCableManager.mjs';
import { CABLE_PHYSICS, CABLE_INTERACTION, MAX_CABLES_PER_INPUT } from '../WebUI/src/rack-kit/cables/cableConstants.mjs';

test('regla: max 1 cable por entrada - el segundo reemplaza al primero', () => {
    const manager = new PatchCableManager();
    manager.addCable('a', 'out', 'b', 'in_1', '#ff0000', false);
    manager.addCable('c', 'out', 'b', 'in_1', '#00ff00', false);
    const intoIn1 = [...manager.cables.values()].filter(c => c.toId === 'b.in_1');
    assert.equal(intoIn1.length, 1, 'solo debe haber 1 cable en la entrada');
    assert.equal(intoIn1[0].from.instance, 'c', 'debe ser el cable manual');
    assert.equal(manager.cables.size, 1, 'el cable anterior fue reemplazado');
});

test('regla: fan-out libre desde cualquier salida - varios cables por out', () => {
    const manager = new PatchCableManager();
    manager.addCable('a', 'out', 'b', 'in_1', null, false);
    manager.addCable('a', 'out', 'c', 'in_1', null, false);
    manager.addCable('a', 'out', 'd', 'in_1', null, false);
    const fromA = [...manager.cables.values()].filter(c => c.fromId === 'a.out');
    assert.equal(fromA.length, 3, '3 cables desde la misma salida');
    assert.equal(manager.cables.size, 3);
});

test('regla: un cable normalled no sobrescribe un cable manual existente', () => {
    const manager = new PatchCableManager();
    manager.addCable('c', 'out', 'b', 'in_1', null, false);
    const result = manager.addCable('a', 'out', 'b', 'in_1', null, true);
    assert.equal(result, false, 'normalled no debe pisar al cable manual');
    assert.equal(manager.cables.size, 1);
    assert.equal(manager.findCableByTo('b.in_1')?.from.instance, 'c');
});

test('regla: cable manual sustituye automaticamente al normalled y createCable funciona', () => {
    const manager = new PatchCableManager();
    manager.addCable('a', 'out', 'b', 'in_1', null, true);
    const manual = manager.createCable('c.out', 'b.in_1', '#ff0000');
    assert.ok(manual, 'cable manual creado');
    assert.equal(manager.cables.size, 1);
    const active = manager.findCableByTo('b.in_1');
    assert.equal(active?.from.instance, 'c');
    assert.equal(active?.normalled, false);
});

test('disconnectCable elimina el cable seleccionado', () => {
    const manager = new PatchCableManager();
    const id = manager.addCable('a', 'out', 'b', 'in_1', null, false).id;
    manager.disconnectCable(id);
    assert.equal(manager.cables.size, 0, 'cable eliminado');
});

test('toggleCables alterna la visibilidad', () => {
    const manager = new PatchCableManager();
    assert.equal(manager.toggleCables(), true, 'primera toggle: hidden=true');
    assert.equal(manager.toggleCables(), false, 'segunda toggle: hidden=false');
});

test('MAX_CABLES_PER_INPUT constante definida', () => {
    assert.equal(MAX_CABLES_PER_INPUT, 1, 'limite es 1 cable por entrada');
});

test('CABLE_PHYSICS valores razonables', () => {
    assert.ok(CABLE_PHYSICS.BASE_SAG > 0, 'BASE_SAG positivo');
    assert.ok(CABLE_PHYSICS.SAG_FACTOR > 0, 'SAG_FACTOR positivo');
    assert.ok(CABLE_PHYSICS.MAX_SAG > CABLE_PHYSICS.BASE_SAG, 'MAX_SAG > BASE_SAG');
    assert.ok(CABLE_PHYSICS.STROKE_WIDTH > 0, 'STROKE_WIDTH positivo');
});

test('CABLE_INTERACTION interacciones activas', () => {
    assert.ok(CABLE_INTERACTION.MIN_DRAG_DISTANCE > 0, 'MIN_DRAG_DISTANCE positivo');
    assert.ok(CABLE_INTERACTION.GHOST_RADIUS > 0, 'GHOST_RADIUS positivo');
    assert.ok(CABLE_INTERACTION.CURVE_SAMPLES > 0, 'CURVE_SAMPLES positivo');
});

test('archivo bajo 200 lineas, LF, sin BOM, sin emojis', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = path.join(here, '..', 'WebUI', 'src', 'rack-kit', 'cables', 'patchCableManager.mjs');
    const buf = fs.readFileSync(src);
    assert.equal(buf[0] === 0xef, false, 'BOM detectado');
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r'), false, 'CRLF detectado');
    const lines = text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
    assert.ok(lines < 200, `lineas: ${lines}`);
    assert.ok(!/[\u{1F000}-\u{1FAFF}]/u.test(text), 'emoji detectado');
});
