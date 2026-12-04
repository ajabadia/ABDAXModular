// Generador de wrappers .axo para Ksoloti 1.1.0 a partir de un .module.json y una
// cabecera float-only de Source/DSP/Primitives/ (docs/18, 18.1 y 18.5). Solo node:*.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const APP_VERSION = '1.1.0';
export const Q27 = '134217728.0f';
const INLET_TAGS = { audio: 'frac32buffer', cv: 'frac32', gate: 'bool32.risingfalling', trig: 'bool32.risingfalling' };
const OUTLET_TAGS = { audio: 'frac32buffer', cv: 'frac32', gate: 'bool32', trig: 'bool32' };
const TYPE_FALLBACK = { in: 'cv', out: 'cv' };

const xml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function loadManifest(source) {
  if (typeof source !== 'string') return source;
  return JSON.parse(fs.readFileSync(source, 'utf8'));
}

/** La ruta del .hpp se emite como include nativo de Ksoloti: ./dsp_core/<fichero>. */
export const includePathOf = (header) => `./${String(header).replace(/^(\.\.?\/)+/, '')}`;

/** uuid estable por modulo + clase + include normalizado: regenerar el wrapper no cambia la identidad. */
export const axoUuid = (moduleId, className, header) =>
  crypto.createHash('sha1').update(`${moduleId}|${className}|${includePathOf(header)}`).digest('hex');

const cdata = (code) => `<![CDATA[\n${code}\n]]>`;

const describe = (manifest) =>
  manifest.metadata?.description ?? manifest.metadata?.name ?? manifest.id;

/** Esqueleto de estado del objeto: nucleo float-only en pila (sin new/malloc, docs/18 18.1.3). */
function declarationCode({ className, params }) {
  return [
    `${className} core;`,
    'float in_f[16];',
    'float out_f[16];',
    ...params.map(([name]) => `int32_t param_${name};`),
  ].join('\n');
}

/** k-rate (3 kHz): parametros Q27 -> float normalizado y unica llamada a setParamsNormalized. */
function krateCode({ params }) {
  return [
    `const float kQ27ToFloat = 1.0f / ${Q27};`,
    ...params.map(([name]) => `const float ${name} = (float)param_${name} * kQ27ToFloat;`),
    `core.setParamsNormalized(${params.map(([name]) => name).join(', ')});`,
  ].join('\n');
}

/** srate (48 kHz): entrada Q27 -> float, bloque de 16 y salida float -> Q27 con __SSAT(..., 28). */
function srateCode({ inlets, outlets }) {
  const primary = inlets.find((port) => port.type === 'audio') ?? inlets.find((port) => port.type === 'cv');
  const rest = inlets.filter((port) => port !== primary);
  const lines = [`const float kQ27ToFloat = 1.0f / ${Q27};`];
  if (primary) {
    lines.push('for (int i = 0; i < 16; i++) {', `    in_f[i] = (float)inlet_${primary.id} * kQ27ToFloat;`, '}');
  }
  for (const port of rest) {
    if (port.type === 'audio') {
      lines.push(`const float ${port.id} = (float)inlet_${port.id} * kQ27ToFloat;`);
    } else if (port.type === 'gate' || port.type === 'trig') {
      lines.push(`const bool ${port.id} = inlet_${port.id} != 0;`);
    } else {
      lines.push(`const float ${port.id} = (float)inlet_${port.id} * kQ27ToFloat;`);
    }
  }
  lines.push('core.processBlock(in_f, out_f, 16);');
  for (const port of outlets) {
    const write = `__SSAT((int32_t)(${'out_f[i]'} * ${Q27}), 28)`;
    if (port.type === 'audio') {
      lines.push(`for (int i = 0; i < 16; i++) {`, `    outlet_${port.id}[i] = ${write};`, '}');
    } else {
      lines.push(`outlet_${port.id} = __SSAT((int32_t)(out_f[15] * ${Q27}), 28);`);
    }
  }
  return lines.join('\n');
}

/** Genera el XML .axo completo. Acepta ruta o manifiesto ya parseado. */
export function generateAxo({ manifest: source, className, header, author = 'ABD', license = 'BSD 3-Clause' }) {
  const manifest = loadManifest(source);
  if (!className || !header) throw new Error('className y header son obligatorios');
  const ports = manifest.ports;
  if (!Array.isArray(ports)) throw new Error(`${manifest.id ?? '?'}: el manifiesto no declara ports`);

  const inlets = ports
    .filter((port) => port.direction === 'in')
    .map((port) => ({ ...port, type: port.type ?? TYPE_FALLBACK.in }));
  const outlets = ports
    .filter((port) => port.direction === 'out')
    .map((port) => ({ ...port, type: port.type ?? TYPE_FALLBACK.out }));
  const params = Object.entries(manifest.params ?? {});
  const id = manifest.id;

  if (!id) throw new Error('el manifiesto no declara id');
  const inletLines = inlets.map(
    (port) => `         <${INLET_TAGS[port.type] ?? INLET_TAGS.cv} name="${xml(port.id)}" description="${xml(port.label ?? port.id)}"/>`,
  );
  const outletLines = outlets.map(
    (port) => `         <${OUTLET_TAGS[port.type] ?? OUTLET_TAGS.cv} name="${xml(port.id)}" description="${xml(port.label ?? port.id)}"/>`,
  );
  const paramLines = params.map(
    ([name, spec]) => `         <frac32.u.map name="${xml(name)}" description="${xml(spec.label ?? name)}"/>`,
  );
  const lines = [
    '<objdefs>',
    `   <!-- appVersion="${APP_VERSION}" · wrapper Ksoloti ${APP_VERSION} generado por scripts/gen_axo_stub.mjs -->`,
    `   <obj.normal id="${xml(id)}" uuid="${axoUuid(id, className, header)}" author="${xml(author)}" license="${xml(license)}">`,
    `      <sDescription><![CDATA[${describe(manifest)}]]></sDescription>`,
    `      <author>${xml(author)}</author>`,
    `      <license>${xml(license)}</license>`,
    '      <inlets>',
    ...inletLines,
    '      </inlets>',
    '      <outlets>',
    ...outletLines,
    '      </outlets>',
    '      <displays/>',
    '      <params>',
    ...paramLines,
    '      </params>',
    '      <attribs/>',
    '      <includes>',
    `         <include>${xml(includePathOf(header))}</include>`,
    '      </includes>',
    `      <code.declaration>${cdata(declarationCode({ className, params }))}</code.declaration>`,
    `      <code.init>${cdata('core.prepare(48000.0f);\ncore.reset();')}</code.init>`,
    `      <code.krate>${cdata(krateCode({ params }))}</code.krate>`,
    `      <code.srate>${cdata(srateCode({ inlets, outlets }))}</code.srate>`,
    '   </obj.normal>',
    '</objdefs>',
    '',
  ];
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [manifestPath, className, header] = process.argv.slice(2);
  if (!manifestPath || !className || !header) {
    console.error('uso: node scripts/gen_axo_stub.mjs <modulo.module.json> <clase C++> <ruta.hpp>');
    process.exit(2);
  }
  process.stdout.write(generateAxo({ manifest: manifestPath, className, header }));
}
