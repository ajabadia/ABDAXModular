#!/usr/bin/env node
// Genera Source/Generated/ModuleSpecs.gen.h y WebUI/src/generated/moduleCatalog.gen.ts
// a partir de la unica fuente de verdad: specs/modules/*.module.json.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { validateModuleSpec } from './lib/validateModuleSpec.mjs';
import { emitCppSpecs } from './lib/emitCppSpecs.mjs';
import { emitTsCatalog } from './lib/emitTsCatalog.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const REPO_ROOT = path.resolve(HERE, '..');
export const SPEC_DIR = path.join('specs', 'modules');
export const CPP_OUTPUT = path.join('Source', 'Generated', 'ModuleSpecs.gen.h');
export const TS_OUTPUT = path.join('WebUI', 'src', 'generated', 'moduleCatalog.gen.ts');
const USAGE = 'uso: node scripts/generate_registry.mjs [--check] [--root <dir>]';

export function loadSpecs(root = REPO_ROOT) {
  const directory = path.join(root, SPEC_DIR);
  if (!fs.existsSync(directory)) throw new Error(`no existe el directorio de manifiestos: ${directory}`);
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith('.module.json'))
    .sort()
    .map((file) => JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8')));
}

export function validateSpecs(specs) {
  const errors = [];
  const ids = new Set();
  if (specs.length === 0) errors.push('specs/modules: no hay ningun manifiesto *.module.json');
  for (const spec of specs) {
    const id = typeof spec?.id === 'string' && spec.id.length > 0 ? spec.id : '(sin id)';
    for (const error of validateModuleSpec(spec)) errors.push(`${id}: ${error}`);
    if (ids.has(id)) errors.push(`${id}: id de modulo duplicado`);
    ids.add(id);
  }
  return errors;
}

export function buildOutputs(specs) {
  return [
    { file: CPP_OUTPUT, content: emitCppSpecs(specs) },
    { file: TS_OUTPUT, content: emitTsCatalog(specs) },
  ];
}

export function writeOutputs(root, outputs) {
  for (const output of outputs) {
    const target = path.join(root, output.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, output.content, { encoding: 'utf8' });
  }
}

export function checkOutputs(root, outputs) {
  return outputs
    .filter((output) => {
      const target = path.join(root, output.file);
      return !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== output.content;
    })
    .map((output) => output.file);
}

export function run(argv, defaultRoot = REPO_ROOT) {
  let check = false;
  let root = defaultRoot;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--check') check = true;
    else if (argument === '--root') {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith('--')) {
        console.error('falta el valor de --root');
        return 2;
      }
      root = path.resolve(value);
      index += 1;
    } else if (argument === '--help' || argument === '-h') {
      console.log(USAGE);
      return 0;
    } else {
      console.error(`argumento no reconocido: ${argument}`);
      console.error(USAGE);
      return 2;
    }
  }

  const specs = loadSpecs(root);
  const errors = validateSpecs(specs);
  if (errors.length > 0) {
    console.error(`manifiestos invalidos (${errors.length} errores):`);
    for (const error of errors) console.error(`  ${error}`);
    return 1;
  }

  const outputs = buildOutputs(specs);
  if (check) {
    const stale = checkOutputs(root, outputs);
    if (stale.length > 0) {
      console.error('registry desactualizado; ejecuta node scripts/generate_registry.mjs:');
      for (const file of stale) console.error(`  ${file}`);
      return 1;
    }
    console.log(`registry al dia (${outputs.length} ficheros generados, ${specs.length} modulos)`);
    return 0;
  }

  writeOutputs(root, outputs);
  console.log(`registry generado (${specs.length} modulos)`);
  for (const output of outputs) console.log(`  ${output.file}`);
  return 0;
}

const isMain = process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) process.exitCode = run(process.argv.slice(2));
