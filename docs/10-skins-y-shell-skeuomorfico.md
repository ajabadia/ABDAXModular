# 10 · Skins, estética skeuomórfica y frontera con `ABDShared` (`UnitKit`)

Documento normativo de diseño visual e integración con `ABDShared` para **`ABDAXModular`**, redactado el **2 de diciembre de 2026** tras inspeccionar `_Deprecados/ABDOmega`, `omega-ui-core` y los estándares vigentes `UNIT_UI_KIT_AND_SHELL_GUIDE.md` y `SYNTH_SUITE_KIT_AND_DUAL_HOST_STANDARD.md`.

---

## 10.1 Autoridad de Skins: Mueble + Módulo (Mezcla Eurorack y Modo Uniforme)

En `WebView2`, cada módulo es un contenedor DOM aislado (`.module-chassis[data-skin="..."]`). Esto permite combinar la **libertad visual de un Eurorack real** (mezclar módulos de estética distinta en la misma caja) con la **comodidad de un tema global**, separando dos ejes:

### 1. Skin del Mueble (`cabinetSkin` — nivel de patch / aplicación)
Gobierna la carcasa exterior donde se atornillan los módulos:
- Laterales del mueble (madera de nogal estilo **Moog**, aluminio crudo de *flightcase* **Doepfer** o grafito anodizado **ABD Industrial**).
- Raíles metálicos `3U` con labio y sombra proyectada sobre los paneles.
- Paneles ciegos (*blank panels*) que rellenan los `HP` libres de cada fila `3U`.
- Integración con la barra superior `SynthNavBar` y su polaridad `Dark / Light` estándar de la suite.

### 2. Skin de cada Módulo (`moduleSkin` — cascada en 3 prioridades)
Cuando el mueble está en modo **`mixed` (por defecto, comportamiento Eurorack real)**, la skin de cada módulo se resuelve en este orden:

1. **Override de instancia en el patch (`.abdmod` → `module.skin`):** Si el usuario hace clic derecho sobre un módulo concreto y elige *"Skin: Doepfer"*, esa instancia conserva ese acabado en ese patch.
2. **Skin de catálogo en `.module.json` (`defaultSkin`):** Permite que módulos con ADN histórico propio (p. ej. un futuro `juno_chorus` con `defaultSkin: "juno"` o un `moog_vcf` con `defaultSkin: "moog"`) salgan de la paleta con su estética reconocible. En los módulos genéricos vale `"inherit"`.
3. **Herencia del mueble (`"inherit"`):** Adopta automáticamente `cabinetSkin`.

### 3. Conmutador rápido "Uniformar todo al mueble" (`forceCabinetSkin`)
Un botón/opción en la barra permite alternar al instante entre:
- **Modo Mixto:** Respeta las skins individuales de cada módulo.
- **Modo Uniforme (Autoridad única):** Fuerza temporalmente todos los módulos `Auto-Faceplate` a la skin activa del mueble (todo Moog, todo Doepfer o todo Industrial) sin borrar las preferencias guardadas de cada instancia.
- **Protección de carátulas artesanales:** Si en Fase 2 un módulo tiene una carátula custom diseñada a medida con gráficos dedicados (`lockCustomSkin: true` en su bloque `ui`), se respeta su arte salvo que el usuario active expresamente *"Vista estándar accesible"*.

---

## 10.2 Qué rescatamos del antiguo `ABDOmega` para el acabado skeuomórfico

Al auditar `_Deprecados/ABDOmega/ui/` (Eras 4–7) y `omega-ui-core`, identificamos los elementos que daban sensación táctil de hierro real y que **sí** traemos (limpios y tokenizados):

1. **Física atmosférica de sombras y relieve (`vars.css` + `themes/classic`):**
   - Variables de elevación proporcionales a la altura física del componente (`--omega-height`): aro de sombra proyectada (`knob-shadow-ring`), bisel superior iluminado (`inset 0 1px 1px`) y capuchón con brillo especular (`knob-specular`).
   - Soporte dual en `KnobRenderer`: renderizado skeuomórfico puro por CSS/SVG **y** soporte opcional de *filmstrips* (compatible también con `silverFilmstripKnob` / `filmstripFader` de `ABDShared`).
2. **Chasis `3U` y tornillería M3 realista (`chassisRenderer.ts`):**
   - **No se pierden tornillos, madera, raíles ni texturas:** se incluyen tornillos M3 realistas (SVG/CSS nítidos a cualquier zoom, 4 en módulos `≤ 12 HP` y 6/8 en módulos anchos con ranura rotada), laterales de madera de nogal (`moog`) / aluminio (`doepfer`), guías/raíles metálicos y texturas ligeras (`.webp` tileable `< 50 KB` o `bg_tile512.webp` de `ABDShared/Assets/styles/backgrounds.css` con tintado CSS `--abd-bg-tint`).
   - Lo único que se descarta (por norma de `ABDShared`) son los fondos PNG completos de varios megabytes por skin como ocurría en `_Deprecados/ABDOmega plugins/legacy/assets/`. El Encargo 2 se limita a CSS/tokens puros y los assets ligeros (fuentes `Microgramma` / `SevenSegment` y tiles `.webp` de madera/metal) se conectan al montar `WebUI/public/assets/`.
3. **Casquillos de Jack 3,5 mm con profundidad y telemetría (`PortRenderer.ts` + `ports.css`):**
   - Interior hundido con sombra `inset`, tuerca exterior intercambiable por skin y micro-LED central cuya intensidad responde al voltaje instantáneo del puerto.
4. **Tipografía de instrumento físico (`ui/fonts/`):**
   - Rescate de **`Microgramma`** (`microgrammanormal.ttf`, clave para la autenticidad visual de paneles tipo Moog y sintetizadores años 70) y **`SevenSegment.ttf`**, combinadas con `Outfit` y `Share Tech Mono` de `ABDShared/Assets/fonts/`.

### Especificación visual de las 3 Skins base de Fase 1

| Elemento físico | `moog` (Vintage Modular) | `doepfer` (A-100 Lab) | `industrial` (ABD / Omega) |
|---|---|---|---|
| **Superficie del panel** | Negro rugoso (*wrinkle black*) con marcos divisores blancos de `1 px` | Aluminio anodizado plata cepillada verticalmente | Grafito mate oscuro con bisel técnico |
| **Tipografía y escalas** | `Microgramma` blanca en mayúsculas, diales graduados `0..10` / `-5..+5` | Técnica condensada negra; **salidas sobre pastilla negra con texto blanco** (sello Doepfer) | `Outfit` / `Share Tech Mono` hielo con acentos `#00f0ff` y ámbar |
| **Knobs (`Auto-Faceplate`)** | Negros estriados con faldón plateado (*skirted knob*) e índice blanco | Potenciómetro alemán gris/negro con puntero claro | Oscuros con marcador luminoso y halo sutil |
| **Jacks 3,5 mm** | Arandela circular cromada | Tuerca hexagonal metálica | Anillo codificado por señal (`audio` cian, `cv` ámbar, `gate` blanco) |
| **Mueble asociado** | Laterales de madera de nogal cálida | Bastidor de aluminio crudo industrial | Chasis negro mate de laboratorio ABD |

*(En Fase 3 se podrán activar también skins heredadas de `ABDShared/Assets/styles/themes/` —`juno`, `ms2000`, `cz101`, `deepmind`— para los módulos inspirados en esos sintetizadores).*

---

## 10.3 Relación con `ABDShared` (`UnitKit v2` y Shells): qué va dónde

`ABDShared` cuenta ya (estándar `2026-12-01`) con `UnitKit v2`, `UnitEngineShell` (motores por tarjetas/pestañas para `ABDMCX0X` y standalones) y `UnitFxShell` (efectos), sujetos a **4 compuertas estrictas**:
1. Ningún fichero `.js`/`.ts`/`.css` supera **199 líneas**.
2. **Cero literales de color (`#hex`, `rgb`, `rgba`)** fuera de las hojas de tokens.
3. **Cero llamadas a `window.__JUCE__`** dentro de componentes compartidos (todo pasa por `bridge` inyectado y `safeSetBridgeParam`).
4. **Cero emojis** en UI o código (solo SVG monocromo o texto).

Para aprovechar toda la potencia de `ABDShared` **sin arriesgar romper otros sintetizadores durante el arranque de `ABDAXModular`**, seguimos una estrategia en tres niveles:

### A. Lo que consumimos directamente de `ABDShared` desde el Día 1 (NO copiar de `ABDOmega/ui`)
Se descartan por completo la barra superior, modales, teclado y consola casera de `_Deprecados/ABDOmega/ui/index.html`, usando en su lugar los estándares vivos de `@abdsynths/shared`:
- **`createSynthNavBar`** (menús reales, canal MIDI `1..16`, selector de dispositivos `HardwareMidiPicker`, selector de tema + polaridad Oscuro/Claro, botón de diagnóstico 440 Hz y `AboutDialog` + `AutoUpdater`).
- **`WebFrame v2` (`createModalDialog` + `OverlayFocus`)** para cualquier ventana flotante o cajón lateral (`drawer.js`), garantizando cierre LIFO con `Escape` sin disparar notas QWERTY.
- **`drag-core.js` y `unitKitParamMath.js`** para que todos los knobs/sliders skeuomórficos compartan exactamente el mismo tacto de ratón, rueda, ajuste fino, `beginGesture`/`endGesture` (automatización DAW) y protección `safeSetBridgeParam` contra `NaN`/`Inf`.
- **`mountFitStage`**, **`@abdsynths/midi-keyb`**, **`@abdsynths/scope`**, **`DisplayStateBus` (`mountUniversalLcd`)** y **`ModMatrix v2`** (que además puede cubrir o complementar la vista de matriz).

### B. Incubación en `ABDAXModular` → Promoción a `UnitRackShell` en `ABDShared` (Fase 2/3)
`UnitKit` tiene hoy `UnitEngineShell` y `UnitFxShell`, pero **no tiene todavía un shell Eurorack con jacks y latiguillos**.
- **En Fase 1 (Incubación segura):** Construimos el kit Eurorack skeuomórfico dentro de `ABDAXModular/WebUI/src/rack-kit/` (`EurorackCabinet3U`, `ModuleChassis3U`, `SkeuoKnob`, `PortSocket`, `PatchCableLayer` y los temas `moog.css` / `doepfer.css` / `industrial.css`), **escribiéndolo ya desde el primer día con las 4 reglas de `UnitKit`** (`< 200` líneas por fichero, `0` colores literales fuera de tokens, `0` `window.__JUCE__`, `0` emojis).
- **En Fase 2/3 (Promoción opcional a `ABDShared`):** Una vez probado en combate en `ABDAXModular`, ese `rack-kit/` podrá moverse limpiamente a `ABDShared/Components/UnitKit/unitRackShell.js` (convirtiéndose en el **3.er Shell oficial de `ABDShared`**), útil si en el futuro `ABDMCX0X` o `ABDAudioLab` quieren mostrar cadenas modulares o racks de efectos cableables.
- **Además, por el lado del motor (`ISoundEngine`):** Como un patch de `ABDAXModular` implementa `ISoundEngine` en C++, cuando se cargue un patch modular *dentro* de `ABDMCX0X` como instrumento de una pista, podrá exponer sus macros principales en un `UnitEngineShell` compacto estándar sin tener que abrir todo el mueble de cables.

### C. Lo que permanece siempre exclusivo de `ABDAXModular`
- El navegador e instanciador de módulos `.module.json` en filas `3U`.
- El modo in-situ de edición de carátulas `.module.json` y el cajón oculto de auditoría con Monaco Editor.
- La gestión de archivos `.abdmod` y bancos `.abdmodbank`.
- El semáforo de compatibilidad hardware y los exportadores a Axoloti (`.axp`) y Pure Data (`.pd`).
