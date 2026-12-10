// Emisor C++20 freestanding de Source/Generated/ModuleSpecs.gen.h.
// Solo std::string_view, float, enteros y std::array: sin std::string, sin heap.

import {
  CPP_TYPE_DECLARATIONS,
  DIRECTION_ENUM,
  FAMILY_ENUM,
  PORT_TYPE_ENUM,
  PROFILE_ENUM,
  SKIN_ENUM,
  TELEMETRY_ENUM,
  collect,
  cppString,
  enumBlock,
  floatLiteral,
} from './cppSpecModel.mjs';
import { CPP_HELPERS, CPP_STRUCTS } from './cppSpecText.mjs';
import { DEFAULT_TEXT_MAX_LENGTH } from './specRules.mjs';

function paramRow(entry) {
  const { param } = entry;
  const step = param.step === undefined ? 0 : param.step;
  const exponent = param.exponent === undefined ? 1 : param.exponent;
  const row = [
    `ParamId::${entry.enumName}`,
    `ModuleId::${entry.module}`,
    cppString(entry.name),
    cppString(param.label),
    floatLiteral(param.min),
    floatLiteral(param.max),
    floatLiteral(param.default),
    floatLiteral(step),
    floatLiteral(exponent),
    cppString(param.units ?? ''),
    String(entry.firstChoice),
    String(entry.choiceCount),
    param.step === undefined ? '0' : '1',
    param.exponent === undefined ? '0' : '1',
  ];
  return `    { ${row.join(', ')} },`;
}

function moduleRow(row) {
  const { module } = row;
  const values = [
    `ModuleId::${module.id}`,
    cppString(module.id),
    FAMILY_ENUM[module.metadata.family],
    cppString(module.metadata.version),
    String(module.metadata.rack.hp),
    SKIN_ENUM[module.metadata.defaultSkin ?? 'inherit'],
    PROFILE_ENUM[module.export.profile],
    cppString(module.export.axoloti?.object ?? ''),
    String(row.firstParam),
    String(row.paramCount),
    String(row.firstPort),
    String(row.portCount),
    String(row.firstTelemetry),
    String(row.telemetryCount),
  ];
  return `    { ${values.join(', ')} },`;
}

function portRow(entry) {
  const { port } = entry;
  const values = [
    `PortId::${entry.enumName}`,
    `ModuleId::${entry.module}`,
    cppString(port.id),
    cppString(port.label),
    DIRECTION_ENUM[port.direction],
    PORT_TYPE_ENUM[port.type],
  ];
  return `    { ${values.join(', ')} },`;
}

export function emitCppSpecs(specs) {
  const { modules, params, textParams, ports, telemetry, choices, moduleRows } = collect(specs);
  const ceilings = [...specs]
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
    .flatMap((module) => (module.polyphonyCeilings ?? []).map((voices, model) => ({ id: module.id, model, voices })));
  const lines = [
    '// Generated file: do not edit by hand.',
    '// Source of truth: specs/modules/*.module.json',
    '// Regenerate with: node scripts/generate_registry.mjs',
    '// C++20 freestanding: sin heap, sin std::string, solo std::string_view y tablas constexpr.',
    '#pragma once',
    '',
    '#include <array>',
    '#include <cstdint>',
    '#include <string_view>',
    '',
    'namespace abd::axmod::spec {',
    '',
    ...enumBlock('ModuleId', 'std::uint8_t', modules.map((module, index) => `${module.id} = ${index}`)),
    ...CPP_TYPE_DECLARATIONS,
    ...enumBlock('ParamId', 'std::uint16_t', ['none = 0', ...params.map((param, index) => `${param.enumName} = ${index + 1}`)]),
    ...enumBlock('TextParamId', 'std::uint16_t', ['none = 0', ...textParams.map((entry, index) => `${entry.enumName} = ${index + 1}`)]),
    ...enumBlock('PortId', 'std::uint16_t', ['none = 0', ...ports.map((port, index) => `${port.enumName} = ${index + 1}`)]),
    ...enumBlock('TelemetryId', 'std::uint16_t', ['none = 0', ...telemetry.map((entry, index) => `${entry.enumName} = ${index + 1}`)]),
    ...CPP_STRUCTS,
    '// Columnas: id, module, name, label, min, max, default, step, exponent, units, firstChoice, choiceCount, hasStep, hasExponent',
    `inline constexpr std::array<ParamSpec, ${params.length}> kParams { {`,
    ...params.map((entry) => paramRow(entry)),
    '} };',
    '',
    '// Columnas: id, module, name, label, defaultValue, maxLength',
    `inline constexpr std::array<TextParamSpec, ${textParams.length}> kTextParams { {`,
    ...textParams.map((entry) => `    { TextParamId::${entry.enumName}, ModuleId::${entry.module}, ${cppString(entry.name)}, ${cppString(entry.param.label)}, ${cppString(entry.param.default)}, ${entry.param.maxLength ?? DEFAULT_TEXT_MAX_LENGTH} },`),
    '} };',
    '',
    '// Columnas: param, label, value',
    `inline constexpr std::array<ChoiceSpec, ${choices.length}> kChoices { {`,
    ...choices.map((choice) => `    { ParamId::${choice.param}, ${cppString(choice.label)}, ${floatLiteral(choice.value)} },`),
    '} };',
    '',
    '// Columnas: id, module, name, label, direction, type',
    `inline constexpr std::array<PortSpec, ${ports.length}> kPorts { {`,
    ...ports.map((entry) => portRow(entry)),
    '} };',
    '',
    '// Columnas: id, module, name, kind',
    `inline constexpr std::array<TelemetrySpec, ${telemetry.length}> kTelemetry { {`,
    ...telemetry.map((entry) => `    { TelemetryId::${entry.enumName}, ModuleId::${entry.module}, ${cppString(entry.entry.id)}, ${TELEMETRY_ENUM[entry.entry.kind]} },`),
    '} };',
    '',
    '// Columnas: id, name, family, version, hp, defaultSkin, profile, axolotiObject, firstParam, paramCount, firstPort, portCount, firstTelemetry, telemetryCount',
    `inline constexpr std::array<ModuleSpec, ${modules.length}> kModules { {`,
    ...moduleRows.map((row) => moduleRow(row)),
    '} };',
    '',
    `static_assert(kModules.size() == ${modules.length});`,
    `static_assert(kParams.size() == ${params.length});`,
    `static_assert(kTextParams.size() == ${textParams.length});`,
    `static_assert(kPorts.size() == ${ports.length});`,
    `static_assert(kTelemetry.size() == ${telemetry.length});`,
    'static_assert(static_cast<std::uint16_t>(kModules[0].id) == 0);',
    '',
    '// Techos de polifonia por modelo declarados en los manifiestos (`polyphonyCeilings`):',
    '// indice de modelo -> voces maximas que renderiza una instancia.',
    'struct PolyphonyCeilingSpec',
    '{',
    '    ModuleId moduleId;',
    '    std::uint8_t model;',
    '    std::uint8_t voices;',
    '};',
    '',
    `inline constexpr std::array<PolyphonyCeilingSpec, ${ceilings.length}> kPolyphonyCeilings { {`,
    ...ceilings.map((entry) => `    { ModuleId::${entry.id}, ${entry.model}, ${entry.voices} },`),
    '} };',
    '',
    '// Techo declarado para un modelo, o `fallback` si el manifiesto no lo declara.',
    'inline constexpr std::uint32_t polyphonyCeiling(ModuleId moduleId, std::uint32_t model, std::uint32_t fallback) noexcept',
    '{',
    '    for (const PolyphonyCeilingSpec& ceiling : kPolyphonyCeilings)',
    '        if (ceiling.moduleId == moduleId && static_cast<std::uint32_t>(ceiling.model) == model)',
    '            return ceiling.voices;',
    '    return fallback;',
    '}',
    '',
    ...CPP_HELPERS,
    '} // namespace abd::axmod::spec',
  ];
  return `${lines.join('\n')}\n`;
}
