// Fixtures inline y helpers de formato para tests de indexador Ksoloti.
// Se importa solo desde scripts/ksoloti_index.test.mjs.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';

const LS = String.fromCharCode(10);
const CR = String.fromCharCode(13);
const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

function bomCheck(path) {
  const buf = readFileSync(path);
  assert.ok(!buf.slice(0, 3).equals(BOM), `BOM detectado en ${path}`);
}

function lfCheck(path) {
  const text = readFileSync(path, 'utf-8');
  assert.ok(!text.includes(CR), `CR detectado en ${path}`);
}

function lineLimit(path, max) {
  const text = readFileSync(path, 'utf-8');
  const lines = text.split(LS).filter((l) => l !== '');
  assert.ok(lines.length <= max, `${path}: ${lines.length} lineas, maximo ${max}`);
}

const NOISE_FIXTURE =
  '<objdefs><obj.normal id="noise" library="test">' +
  '<sDescription>white noise generator</sDescription>' +
  '<inlets><frac32 name="in" description="input signal"/></inlets>' +
  '<outlets><frac32 name="out" description="output signal"/></outlets>' +
  '<params><frac32 name="p" description="parameter"/></params>' +
  '<attribs><combo name="a" description="attribute"/></attribs>' +
  '</obj.normal></objdefs>';

const GLIDE_FIXTURE =
  '<objdefs><obj.normal id="glide" library="test">' +
  '<sDescription>exponential smooth with enable</sDescription>' +
  '<inlets>' +
  '<frac32 name="in" description="input"/>' +
  '<bool32 name="en" description="enable"/>' +
  '</inlets>' +
  '<outlets><frac32 name="out" description="output" noLabel="true"/></outlets>' +
  '<params><frac32.u.map name="time" noLabel="true"/></params>' +
  '<attribs/>' +
  '</obj.normal></objdefs>';

const MIX2_FIXTURE =
  '<objdefs>' +
  '<obj.normal id="mix 2" library="test">' +
  '<sDescription>2 input k-rate mixer</sDescription>' +
  '<inlets>' +
  '<frac32 name="bus_in" description="input with unity gain"/>' +
  '<frac32 name="in1" description="input 1"/>' +
  '<frac32 name="in2" description="input 2"/>' +
  '</inlets>' +
  '<outlets><frac32 name="out" description="mix out" noLabel="true"/></outlets>' +
  '<params>' +
  '<frac32.u.map name="gain1"><DefaultValue v="32.0"/></frac32.u.map>' +
  '<frac32.u.map name="gain2"><DefaultValue v="32.0"/></frac32.u.map>' +
  '</params>' +
  '<attribs/>' +
  '</obj.normal>' +
  '</objdefs>';

export { bomCheck, lfCheck, lineLimit, NOISE_FIXTURE, GLIDE_FIXTURE, MIX2_FIXTURE };
