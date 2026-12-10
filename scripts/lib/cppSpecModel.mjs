// Modelo intermedio y texto C++ fijo del header generado.
// Las listas de valores salen de specRules: una sola fuente para validador, C++ y TS.

import {
  FAMILIES,
  PORT_DIRECTIONS,
  PORT_TYPES,
  PROFILES,
  SKINS,
  TELEMETRY_KINDS,
  byParamName,
  bySpecId,
} from './specRules.mjs';

const cppIdentifier = (value) => String(value).replace(/[^A-Za-z0-9_]/g, '_');
const toCppEnum = (enumName, values) => Object.fromEntries(values.map((value) => [value, `${enumName}::${cppIdentifier(value)}`]));

export const FAMILY_ENUM = toCppEnum('Family', FAMILIES);
export const SKIN_ENUM = toCppEnum('SkinId', SKINS);
export const PROFILE_ENUM = toCppEnum('ExportProfile', PROFILES);
export const DIRECTION_ENUM = toCppEnum('PortDirection', PORT_DIRECTIONS);
export const PORT_TYPE_ENUM = toCppEnum('PortType', PORT_TYPES);
export const TELEMETRY_ENUM = toCppEnum('TelemetryKind', TELEMETRY_KINDS);

export const cppString = (value) => JSON.stringify(String(value));
export const floatLiteral = (value) => (Number.isInteger(value) ? `${value.toFixed(1)}f` : `${value}f`);

export function enumBlock(name, baseType, entries) {
  return [`enum class ${name} : ${baseType}`, '{', ...entries.map((entry) => `    ${entry},`), '};', ''];
}

const CPP_ENUM_TYPES = [
  ['Family', FAMILIES],
  ['SkinId', SKINS],
  ['ExportProfile', PROFILES],
  ['PortDirection', PORT_DIRECTIONS],
  ['PortType', PORT_TYPES],
  ['TelemetryKind', TELEMETRY_KINDS],
];

export const CPP_TYPE_DECLARATIONS = CPP_ENUM_TYPES.flatMap(([name, values]) =>
  enumBlock(name, 'std::uint8_t', values.map((value, index) => `${cppIdentifier(value)} = ${index}`)),
);

export function collect(specs) {
  const modules = [...specs].sort(bySpecId);
  const params = [];
  const textParams = [];
  const ports = [];
  const telemetry = [];
  const choices = [];
  const moduleRows = [];
  for (const module of modules) {
    const firstParam = params.length;
    for (const [name, param] of Object.entries(module.params ?? {}).sort(byParamName)) {
      if (param.type === 'text') {
        textParams.push({ enumName: `${module.id}_${name}`, module: module.id, name, param });
        continue;
      }
      const hasChoices = Array.isArray(param.choices) && param.choices.length > 0;
      const firstChoice = hasChoices ? choices.length : 0;
      if (hasChoices) for (const choice of param.choices) choices.push({ param: `${module.id}_${name}`, label: choice.label, value: choice.value });
      params.push({ enumName: `${module.id}_${name}`, module: module.id, name, param, firstChoice, choiceCount: hasChoices ? param.choices.length : 0 });
    }
    const firstPort = ports.length;
    for (const port of module.ports ?? []) ports.push({ enumName: `${module.id}_${port.id}`, module: module.id, port });
    const firstTelemetry = telemetry.length;
    for (const entry of module.telemetry ?? []) telemetry.push({ enumName: `${module.id}_${entry.id}`, module: module.id, entry });
    moduleRows.push({
      module,
      firstParam,
      paramCount: params.length - firstParam,
      firstPort,
      portCount: ports.length - firstPort,
      firstTelemetry,
      telemetryCount: telemetry.length - firstTelemetry,
    });
  }
  return { modules, params, textParams, ports, telemetry, choices, moduleRows };
}
