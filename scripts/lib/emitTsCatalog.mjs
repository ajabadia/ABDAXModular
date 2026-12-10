// Emisor TypeScript de WebUI/src/generated/moduleCatalog.gen.ts.
// Tipos estrictos y array MODULE_CATALOG congelado en orden alfabetico por id.

import { DEFAULT_TEXT_MAX_LENGTH, FAMILIES, PORT_DIRECTIONS, PORT_TYPES, PROFILES, SKINS, TELEMETRY_KINDS, byParamName, bySpecId } from './specRules.mjs';

const tsString = (value) => JSON.stringify(String(value));
const union = (values) => values.map((value) => `'${value}'`).join(' | ');
const num = (value) => String(value);

function paramEntry(name, param) {
  const choices = Array.isArray(param.choices) && param.choices.length > 0
    ? param.choices.map((choice) => `Object.freeze({ label: ${tsString(choice.label)}, value: ${num(choice.value)} })`).join(', ')
    : '';
  const fields = [
    `id: ${tsString(name)}`,
    `label: ${tsString(param.label)}`,
    `min: ${num(param.min)}`,
    `max: ${num(param.max)}`,
    `default: ${num(param.default)}`,
    `step: ${param.step === undefined ? 'null' : num(param.step)}`,
    `exponent: ${param.exponent === undefined ? 'null' : num(param.exponent)}`,
    `units: ${tsString(param.units ?? '')}`,
    `choices: Object.freeze([${choices}])`,
  ];
  return `            Object.freeze({ ${fields.join(', ')} }),`;
}

function textParamEntry(name, param) {
  return `            Object.freeze({ id: ${tsString(name)}, label: ${tsString(param.label)}, default: ${tsString(param.default)}, maxLength: ${num(param.maxLength ?? DEFAULT_TEXT_MAX_LENGTH)} }),`;
}

function portEntry(port) {
  return `            Object.freeze({ id: ${tsString(port.id)}, label: ${tsString(port.label)}, direction: '${port.direction}', type: '${port.type}' }),`;
}

function telemetryEntry(entry) {
  return `            Object.freeze({ id: ${tsString(entry.id)}, kind: '${entry.kind}' }),`;
}

function mapEntries(map) {
  return Object.entries(map ?? {}).map(([key, value]) => `${tsString(key)}: ${tsString(value)}`).join(', ');
}

function moduleEntries(module) {
  const metadata = module.metadata;
  const bridge = module.export.bypassBridge;
  const textParams = Object.entries(module.params ?? {}).filter(([, param]) => param.type === 'text').sort(byParamName);
  return [
    '    Object.freeze({',
    `        id: ${tsString(module.id)},`,
    `        name: ${tsString(metadata.name)},`,
    `        family: '${metadata.family}',`,
    `        version: ${tsString(metadata.version)},`,
    `        description: ${tsString(metadata.description ?? '')},`,
    `        tags: Object.freeze([${(metadata.tags ?? []).map((tag) => tsString(tag)).join(', ')}]),`,
    `        defaultSkin: '${metadata.defaultSkin ?? 'inherit'}',`,
    `        hp: ${num(metadata.rack.hp)},`,
    '        params: Object.freeze([',
    ...Object.entries(module.params ?? {}).filter(([, param]) => param.type !== 'text').sort(byParamName).map(([name, param]) => paramEntry(name, param)),
    '        ]),',
    ...(textParams.length > 0 ? [
      '        textParams: Object.freeze([',
      ...textParams.map(([name, param]) => textParamEntry(name, param)),
      '        ]),',
    ] : []),
    '        ports: Object.freeze([',
    ...(module.ports ?? []).map((port) => portEntry(port)),
    '        ]),',
    '        telemetry: Object.freeze([',
    ...(module.telemetry ?? []).map((entry) => telemetryEntry(entry)),
    '        ]),',
    '        export: Object.freeze({',
    `            profile: '${module.export.profile}',`,
    `            bypassBridge: ${bridge === undefined ? 'null' : `Object.freeze({ fromIn: ${tsString(bridge.fromIn)}, toOut: ${tsString(bridge.toOut)} })`},`,
    `            axolotiObject: ${module.export.axoloti === undefined ? 'null' : tsString(module.export.axoloti.object)},`,
    `            axolotiParamMap: Object.freeze({ ${mapEntries(module.export.axoloti?.paramMap)} }),`,
    `            axolotiPortMap: Object.freeze({ ${mapEntries(module.export.axoloti?.portMap)} }),`,
    `            puredataObject: ${module.export.puredata === undefined ? 'null' : tsString(module.export.puredata.object)},`,
    '        }),',
    '    }),',
  ];
}

const TYPE_LINES = [
  `export type ModuleFamily = ${union(FAMILIES)};`,
  `export type ModuleSkin = ${union(SKINS)};`,
  `export type ExportProfile = ${union(PROFILES)};`,
  `export type PortDirection = ${union(PORT_DIRECTIONS)};`,
  `export type PortType = ${union(PORT_TYPES)};`,
  `export type TelemetryKind = ${union(TELEMETRY_KINDS)};`,
];

const INTERFACE_LINES = [
  'export interface ParamChoiceSpec',
  '{',
  '    readonly label: string;',
  '    readonly value: number;',
  '}',
  '',
  'export interface ParamSpec',
  '{',
  '    readonly id: string;',
  '    readonly label: string;',
  '    readonly min: number;',
  '    readonly max: number;',
  '    readonly default: number;',
  '    readonly step: number | null;',
  '    readonly exponent: number | null;',
  '    readonly units: string;',
  '    readonly choices: readonly ParamChoiceSpec[];',
  '}',
  '',
  'export interface TextParamSpec',
  '{',
  '    readonly id: string;',
  '    readonly label: string;',
  '    readonly default: string;',
  '    readonly maxLength: number;',
  '}',
  '',
  'export interface PortSpec',
  '{',
  '    readonly id: string;',
  '    readonly label: string;',
  '    readonly direction: PortDirection;',
  '    readonly type: PortType;',
  '}',
  '',
  'export interface TelemetrySpec',
  '{',
  '    readonly id: string;',
  '    readonly kind: TelemetryKind;',
  '}',
  '',
  'export interface BypassBridgeSpec',
  '{',
  '    readonly fromIn: string;',
  '    readonly toOut: string;',
  '}',
  '',
  'export interface ExportSpec',
  '{',
  '    readonly profile: ExportProfile;',
  '    readonly bypassBridge: BypassBridgeSpec | null;',
  '    readonly axolotiObject: string | null;',
  '    readonly axolotiParamMap: Readonly<Record<string, string>>;',
  '    readonly axolotiPortMap: Readonly<Record<string, string>>;',
  '    readonly puredataObject: string | null;',
  '}',
  '',
  'export interface ModuleSpec',
  '{',
  '    readonly id: string;',
  '    readonly name: string;',
  '    readonly family: ModuleFamily;',
  '    readonly version: string;',
  '    readonly description: string;',
  '    readonly tags: readonly string[];',
  '    readonly defaultSkin: ModuleSkin;',
  '    readonly hp: number;',
  '    readonly params: readonly ParamSpec[];',
  '    readonly textParams?: readonly TextParamSpec[];',
  '    readonly ports: readonly PortSpec[];',
  '    readonly telemetry: readonly TelemetrySpec[];',
  '    readonly export: ExportSpec;',
  '}',
  '',
];

export function emitTsCatalog(specs) {
  const modules = [...specs].sort(bySpecId);
  const lines = [
    '// Generated file: do not edit by hand.',
    '// Source of truth: specs/modules/*.module.json',
    '// Regenerate with: node scripts/generate_registry.mjs',
    '',
    ...TYPE_LINES,
    '',
    ...INTERFACE_LINES,
    'export const MODULE_CATALOG: readonly ModuleSpec[] = Object.freeze([',
    ...modules.flatMap((module) => moduleEntries(module)),
    ']);',
  ];
  return `${lines.join('\n')}\n`;
}
