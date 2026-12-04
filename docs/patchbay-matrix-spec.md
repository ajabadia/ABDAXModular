# PatchbayMatrix — vista matricial de cables (Fase 2)

> Lógica pura del *spike* `scripts/patchbay_matrix_spike.mjs`: convierte un patch `.abdmod` en una rejilla **salidas × entradas** para auditar y editar patches densos (más de 30 cables) sin que los cables se superpongan. No hay DOM ni SVG aquí: el modelo y el toggle se prueban en Node y la vista los consume después.

---

## 1. Por qué una matriz

En la vista de rack cada cable es una curva entre dos jacks; con 30+ cables y módulos de 6–10 HP las curvas se cruzan y tapan los jacks. La matriz cambia el problema de sitio: cada **salida** es una fila (en orden de rack), cada **entrada** una columna (mismo orden), y un cable es una celda marcada. Se puede leer de un vistazo qué alimenta cada entrada, qué reparte cada salida y qué entradas están libres, sin geometría.

Alcance del spike: el modelo, los filtros y la regla de un cable por entrada. La rejilla virtualizada, el zoom y la interacción de teclado son trabajo de UI (Fase 2/3) y quedan descritos en §4.

---

## 2. Modelo de datos

```js
buildMatrixModel(patch, catalog, { signalType = null, moduleId = null })
```

- `patch`: objeto `.abdmod` ya parseado (`rack.modules` + `cables`).
- `catalog`: `Map<moduleId, manifiesto>` de `specs/modules/` (lo devuelve `loadCatalog`). También acepta un objeto plano.
- `signalType`: `'audio' | 'cv' | 'gate' | 'trig' | null`.
- `moduleId`: `instanceId` de una instancia del patch (no el `moduleId` del catálogo), o `null`.

Devuelve:

```js
{
  filters: { signalType, moduleId },
  rows:    [port],   // salidas visibles
  columns: [port],   // entradas visibles
  cells:   [cell],   // una por cable visible
  conflicts: [ { column, signalType, cableIds } ],
  orphans:   [ { id, from, to, reason } ],
  counts:    { cables, cells, normalled, conflicts, orphans },
}
```

`port`:

```js
{ key: 'm_vcf.out', instanceId: 'm_vcf', moduleId: 'vcf', moduleName: 'ABD VCF (Ladder)',
  portId: 'out', label: 'OUT', signalType: 'audio' }
```

`cell`:

```js
{ row: 'm_adsr.env_out', column: 'm_vcf.cutoff_cv',
  from: { instance: 'm_adsr', port: 'env_out' }, to: { instance: 'm_vcf', port: 'cutoff_cv' },
  connected: true, normalled: false, signalType: 'cv', cableId: 'c05' }
```

Reglas del modelo:

| Aspecto | Comportamiento |
| :--- | :--- |
| Orden de ejes | Módulos por `row`, luego `hpPos`, luego orden de declaración; dentro del módulo, orden de `ports` del manifiesto |
| Celdas | Solo cables reales: la matriz es dispersa, no el producto cartesiano de jacks. Un par libre no aparece en `cells` |
| Ejes | Solo puertos con cable visible. `rows.length × columns.length` es el tamaño real a pintar; no se dibujan filas ni columnas vacías |
| `connected` / `normalled` | `connected` es «hay cable»; `normalled` conserva la marca del patch (cable automático, se pinta discontinuo) |
| `signalType` | Tipo del puerto de salida según el catálogo; `'unknown'` si el módulo o el puerto no están en el catálogo |
| Filtro `signalType` | Descarta celdas cuyo tipo no coincide; los ejes se reducen a los puertos usados por lo que queda |
| Filtro `moduleId` | Conserva las celdas con ese extremo en origen **o** destino, así que se ven a la vez el fan-in y el fan-out del módulo; los ejes se reducen a esos puertos |
| `conflicts` | Entradas con más de un cable (estado inválido heredado). Se calcula sobre el patch completo, nunca sobre la vista filtrada |
| `orphans` | Cables cuyo origen o destino no existe en el catálogo/rack. Se listan pero no generan celda, así que no rompen la rejilla |

`conflicts` y `orphans` son globales a propósito: si se filtrara por tipo de señal, un conflicto de CV seguiría siendo un problema del patch aunque la vista esté en audio.

---

## 3. Edición: `toggleMatrixCell`

```js
toggleMatrixCell(patch, from, to, { color = null })
// from/to: { instance, port } o 'instancia.puerto'
// devuelve { action, cables, removed, cable }
```

| `action` | Cuándo | Efecto |
| :--- | :--- | :--- |
| `disconnected` | ya existe un cable `from → to` | lo elimina; `cable: null` |
| `replaced` | el destino ya tenía cable (manual o `normalled`) de otro origen | quita el previo y crea el nuevo, `normalled: false` |
| `connected` | destino libre | añade el cable |

- **Máximo 1 cable por entrada**: `replaced` implementa la regla que ya aplica `PatchCableManager.addCable` (el manual sustituye al normalled; un normalled nunca pisa un manual). Aquí el toggle siempre crea un cable manual.
- **Inmutabilidad**: no se muta `patch` ni el array original; se devuelven arrays nuevos y el cable nuevo como objeto nuevo. `removed` lleva los `id` sustituidos para que el historial pueda deshacer con el mismo id.
- **Ids deterministas**: `cNN` = mayor sufijo numérico existente + 1 (`c10` → `c11`), con dos dígitos. Regenerar el mismo toggle produce el mismo id.
- **Validación**: lanza `instancia desconocida: <id>` si el extremo no está en `rack.modules`, `extremo invalido` si falta instancia o puerto, y `un puerto no se conecta consigo mismo` para `x.out → x.out`.
- El tipo de señal **no** se valida: se permite audio→cv igual que en el rack actual; convertirlo en error es una decisión de producto pendiente (§6).

---

## 4. UX propuesta

- **Rejilla**: cabeceras de fila con `módulo · puerto` (agrupadas por módulo con banda de color de familia) y de columna rotadas 90°; primera columna fija al hacer scroll horizontal.
- **Celdas**: punto relleno = cable manual; aro discontinuo = `normalled`; hueco tenue = par libre (solo se pinta al pasar el ratón, para no generar una rejilla llena).
- **Hover**: resalta la fila y la columna completas y atenúa el resto, que es lo que sustituye al resaltado del cable en la vista de rack. Clic en una celda libre crea el cable; clic en una ocupada lo desconecta; clic en una ocupada por otro origen abre un confirmación «sustituir c08».
- **Filtros**: chips `audio / cv / gate / trig` (multiselección traducida a llamadas con `signalType`, o `null` para todas) y selector de módulo por `instanceId`; el contador `counts` va en la cabecera.
- **Conflictos**: columna con borde rojo y contador; al pulsarla se listan los cables implicados para resolverlos.
- **Densidad**: alto de fila 18 px, ancho de columna 18 px, reutilización de celdas (virtualización) por encima de ~200 celdas visibles; la matriz no dibuja curvas, así que >30 cables no degrada la legibilidad.
- **Teclado**: flechas mueven el foco por la rejilla, `Enter`/`Espacio` alternan la celda, `Esc` cancela la sustitución pendiente.
- **Accesibilidad**: cada celda es un `button` con `aria-label` del tipo `m_vco.out → m_mixer.in_1, audio, normalled`; el estado nunca se comunica solo por color (punto/aro + texto).

---

## 5. Verificación

```bash
node --test scripts/patchbay_matrix_spike.test.mjs
node scripts/patchbay_matrix_spike.mjs   # resumen de los fixtures
```

Cubre: orden de ejes por rack y contenido de `cells` en `classic_mono_bass` (10 cables, 2 normalled) y `lfo_sweep_pad` (12 cables, fan-out doble); filtros por los cuatro tipos de señal y por `moduleId`; `toggleMatrixCell` creando, sustituyendo un normalled y desconectando, siempre con el patch de entrada intacto y un solo cable por entrada tras la operación; detección de conflicto de entrada múltiple y de cable huérfano; y rechazo de instancias desconocidas.

---

## 6. Limitaciones y decisiones abiertas

- **Sin validación de tipo en el toggle**: crear `audio → cv` es posible; el rack tampoco lo impide hoy. Si se decide bloquearlo, la comprobación vive en `toggleMatrixCell` con el catálogo, no en la UI.
- **Conflictos heredados**: el modelo los señala, pero no los repara hasta que se edita la celda afectada.
- **Cables huérfanos** (módulo desinstalado o puerto renombrado) se listan y se ignoran en la rejilla; limpiarlos es tarea del parser/validador, no de la matriz.
- **Reconstrucción completa**: cada cambio vuelve a recorrer `cables` (O(n) con n cables, trivial para cientos). Si la UI lo necesita, el siguiente paso es un diff incremental por `row`/`column`.
- **Sin exportación**: la matriz es una vista; el estado sigue siendo `patch.cables`, así que `.abdmod`, `.axp` y `.pd` no cambian.
