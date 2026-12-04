# Especificación de importación Ksoloti `.axp -> .abdmod`

Fecha base: 2026-12-02

El importador de Fase 2 lee el XML de un patch de Axoloti/Ksoloti, extrae objetos,
parámetros y cables, mapea los `axoloti.object` reconocidos a los módulos de
`specs/modules/*.module.json` y produce un manifiesto `.abdmod` válido con
`schemaVersion 1`.

## Formatos de entrada

### `.axp`

Es el XML del patch guardado por Axoloti/Ksoloti.

Estructura mínima esperada:

- `<patch-1.0 ...>` y `</patch-1.0>`.
- Bloques `<obj ...>` con atributos de tipo, nombre y posición.
- Bloques `<params>`, `<attribs>` dentro de cada `<obj>`.
- Bloque `<nets> ... </nets>` con `<net>` que contiene `<source .../>` y
  `<dest .../>`.

### `.axs`

No es el formato usado por el spike actual. El archivo `.axs` se percibe como una
forma alternativa o auxiliar de Axoloti. Para este spike la referencia es
`.axp`.

### `.axo`

Son las librerías de Ksoloti/framework. El importador no lee `.axo` directamente.
Usa los `specs/modules/*.module.json` de ABDModular como catálogo de mapping, junto a
`KERNEL_MAP` para los objetos que existen en Axoloti pero que aún no tienen módulo en
`specs/modules`.

## Proceso de importación

1. Leer el XML de `.axp`.
2. Buscar el inicio `<patch-1.0`.
3. Recorrer líneas hasta `</patch-1.0>`.
4. Detenerse antes de `<nets>` para parsear objetos y sus parámetros.
5. Localizar `<nets>` y `</nets>`.
6. Parsear cada `<net>` para obtener fuente y destino.
7. Mapear cada objeto `axoloti.object` a un `moduleId`.
8. Registrar los objetos sin equivalente directo en `unsupportedObjects`.
9. Generar el objeto `.abdmod` con módulos, cables y unsupported.

## Parsing XML mínimo

El spike solo implementa el parseo necesario para `.axp`.

- Los atributos se extraen de la línea de apertura del tag.
- Los parámetros se extraen de la línea en la que aparecen, sin recurrir a una
  estructura de árbol XML general.
- Se asume que los bloques `<obj>`, `<params>`, `<attribs>`, `<net>` están en
  líneas distintas, como en el XML real del tutorial usado.

## Mapa de objetos a módulos

El mapping se hace con:

1. Catálogo de `specs/modules/*.module.json`.
2. `KERNEL_MAP` para objetos reconocidos que no están todavía en `specs/modules`.
3. `resolveModuleId()` que devuelve `moduleId` o `null`.

Cuando un objeto no tiene `moduleId` se va a `unsupportedObjects`.

## Objetos no soportados

Un objeto queda en `unsupportedObjects` cuando:

- No tiene equivalente directo en `specs/modules/*.module.json`.
- No está en `KERNEL_MAP`.

El spike actual documenta los unsupported esperados para el tutorial usado:

- `math/*`.
- `patch/comment`.

En general, el campo `unsupportedObjects` es el mecanismo de “no romper importación”:
el patch sigue importándose, pero queda registrado qué objetos no fueron mapeados.

## Cables

Los cables se expresan desde los bloques `<net>`.

Datos mínimos conservados:

- `sourceObj`.
- `sourcePort`.
- `destObj`.
- `destPort`.

El spike actual conserva el enlace entre objetos nombrados en el XML, no los nombres
reconstruidos de los módulos, porque eso permite más trazabilidad durante el parseo.

## `.abdmod` generado

El resultado exporteable tiene:

- `schemaVersion 1.0`.
- `metadata`.
- `modules` con nombre, id, posición y parámetros.
- `cables` con origen y destino.
- `unsupportedObjects`.

No se intenta reconstruir el patch original en Axoloti. El objetivo es llegar a un
manifiesto válido que pueda alimentar el lado de ABDModular.

## Estado del spike

El spike está en `scripts/import_axp_spike.mjs`.

Expone:

- `parseAxp`.
- `toAbdmod`.
- `buildModuleIndex`.
- `resolveModuleId`.
- `KERNEL_MAP`.

Los tests están en `tests/import_axp_spike.test.mjs` y usan el tutorial real
`03_gated_keyboard_sine_oscillator.axp`.

Ejecución de referencia:

- `node --test scripts/wave5_drafts.test.mjs`
- `node --test tests/import_axp_spike.test.mjs`

## Limitaciones actuales

- El parseo es mínimo y asume un XML de Axoloti normal, no un XML arbitrario.
- Los parámetros `frac32.s.map` se reconocen cuando aparecen como línea propia dentro de
  `<params>`.
- Los puertos `outlet`/`inlet` pueden quedar no resueltos si el XML los escribe de forma
  distinta a la esperada.
- No se importa por ahora la data de `.axs` ni de `.axo` directamente.
