/**
 * Comprueba que los objetos elegidos a mano existen de verdad en las fuentes externas.
 * Se salta si este equipo no tiene montados los arboles de contrib o Pure Data.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { CURATED, FIRST_PORTS, REJECTED, SOURCE_ROOTS } from './curated_candidates.mjs';

const THEMES = ['braids', 'fisico', 'cuerda', 'turing', 'euclid', 'percusion', 'reverb', 'chorus', 'phaser'];
const fuentesMontadas = fs.existsSync(SOURCE_ROOTS.axoloti) && fs.existsSync(SOURCE_ROOTS.pd);
const pathOf = (file) => (file.endsWith('.axo') ? `${SOURCE_ROOTS.axoloti}/${file}` : `${SOURCE_ROOTS.pd}/${file}`);

test('cada entrada de la seleccion trae id, fichero y motivo', () => {
  const ficheros = new Set();
  for (const entry of [...CURATED, ...REJECTED]) {
    assert.ok(entry.id?.trim(), 'entrada sin id');
    assert.match(entry.file, /\.(axo|pd|c)$/, `${entry.id} sin fichero valido`);
    assert.ok(entry.motivo?.trim().length >= 10, `${entry.id} sin motivo`);
    assert.ok(!ficheros.has(entry.file), `fichero repetido en la seleccion: ${entry.file}`);
    ficheros.add(entry.file);
  }
});

test('el primer lote sale de CURATED y cubre los temas pedidos', () => {
  const temas = new Set(FIRST_PORTS.map((entry) => entry.theme));
  for (const tema of THEMES) assert.ok(temas.has(tema), `falta el tema ${tema} en FIRST_PORTS`);
  assert.equal(new Set([...FIRST_PORTS, ...CURATED]).size, CURATED.length, 'FIRST_PORTS debe ser un subconjunto de CURATED');
});

test('los ids elegidos y los descartados existen en las fuentes', { skip: fuentesMontadas ? false : 'fuentes externas no montadas' }, () => {
  for (const entry of [...CURATED, ...REJECTED]) {
    const file = pathOf(entry.file);
    assert.ok(fs.existsSync(file), `no existe ${entry.file} (${entry.id})`);
    const src = fs.readFileSync(file, 'utf8');
    const declara = entry.file.endsWith('.axo')
      ? src.includes(`id="${entry.id}"`)
      : src.includes(`gensym("${entry.id}")`) || file.endsWith(`/${entry.id}.pd`);
    assert.ok(declara, `${entry.file} no declara el id ${entry.id}`);
  }
});
