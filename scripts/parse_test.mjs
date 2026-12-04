import { parseAxo } from './index_ksoloti_objects.mjs';

const fixture = `<objdefs><obj.normal id="noise" library="test"><sDescription>white noise generator</sDescription><inlets><frac32 name="in" description="input signal"/></inlets><outlets><frac32 name="out" description="output signal"/></outlets><params><frac32 name="p" description="parameter"/></params><attribs><combo name="a" description="attribute"/></attribs></obj.normal></objdefs>`;

const r = parseAxo(fixture, 'test-fixture-lib');

// parseAxo returns null when no <objdefs> found, or an array/nullable result
if (r === null || (Array.isArray(r) && r.length === 0)) {
  console.error('FAILED: parseAxo returned null/empty for inline fixture');
  process.exit(1);
}

const items = Array.isArray(r) ? r : [r];
const count = items.length;
process.stdout.write(count + ' item(s) parsed from fixture' + String.fromCharCode(10));

if (count === 0) {
  console.error('FAILED: No items parsed from fixture');
  process.exit(1);
}

const item = items[0];
// Verify expected fields exist and have correct values
const expected = {
  id: 'noise',
  library: 'test-fixture-lib',
  inlets_len: 1,
  outlets_len: 1,
  params_len: 1,
  attribs_len: 1
};

const actual = {
  id: item.id,
  library: item.library,
  inlets_len: item.inlets ? item.inlets.length : -1,
  outlets_len: item.outlets ? item.outlets.length : -1,
  params_len: item.params ? item.params.length : -1,
  attribs_len: item.attribs ? item.attribs.length : -1
};

if (item.id !== 'noise') {
  console.error('FAILED: Expected id "noise", got: ' + item.id);
process.exit(1);
}
if (item.inlets.length !== 1) {
console.error('FAILED: Expected 1 inlet, got: ' + item.inlets.length);
process.exit(1);
}
if (item.outlets.length !== 1) {
console.error('FAILED: Expected 1 outlet, got: ' + item.outlets.length);
process.exit(1);
}
if (item.params.length !== 1) {
console.error('FAILED: Expected 1 param, got: ' + item.params.length);
process.exit(1);
}
if (item.attribs.length !== 1) {
console.error('FAILED: Expected 1 attrib, got: ' + item.attribs.length);
process.exit(1);
}  process.stdout.write('SUCCESS: All assertions passed' + String.fromCharCode(10));
process.stdout.write(JSON.stringify(item, null, 2) + String.fromCharCode(10));






