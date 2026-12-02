# 04 · ¿Un editor de patches en el navegador?

Pregunta que surgió en la conversación y que conviene cerrar por escrito, porque condiciona todo lo
demás: si el objetivo final es una app web, el diseño de los módulos cambia.

Medido en `ksoloti-master` el 2 de diciembre de 2026.

---

## 4.1 Qué hace el patcher, en orden

```
.axp (XML)
  → modelo de objetos en Java (Patch, AxoObjectInstance, Inlet, Outlet, Parameter…)
  → Patch.GenerateCode3()   ← ~800 líneas que escupen C
  → Patch.WriteCode()       → <patch>.c en la carpeta temporal de build
  → make con BOARDDEF=BOARD_AXOLOTI_CORE  (arm-none-eabi-gcc)
  → .bin
  → subida por USB (bulk o DFU en Rescue Mode)
```

Tamaño real del patcher:

| | |
|---|---|
| Fuentes Java | 451 ficheros, **72.596 líneas** |
| Codegen | `GenerateCode3()`, líneas 2018–2825 de `Patch.java` |
| Clases de display | **54** (`axoloti/displays/`) |
| Clases de parámetro | **54** (`axoloti/parameters/`) |
| Modelo de objeto | 21 clases (`axoloti/object/`) |
| GUI | Swing + Piccolo2D (el lienzo con zoom y cables) |
| USB | usb4java (libusb), más `dfu-util` para el rescue |

---

## 4.2 Los tres bloqueos duros

1. **gcc no va al navegador.** `arm-none-eabi-gcc` en WebAssembly no es práctico: toolchain enorme,
   sin `fork`/`exec`. La compilación tiene que ocurrir en una máquina — la tuya o un servidor.
   Consecuencia: cualquier opción "web pura" necesita un backend que compile.

2. **USB.** `WebUSB` existe solo en Chromium. En Windows exige el driver WinUSB (el mismo Zadig que
   ya usas) y el DFU del Rescue Mode es otro driver distinto. Firefox y Safari no lo tienen; iOS es
   imposible. "Abrir en cualquier navegador" no existe para la parte de subir patches.

3. **La cola larga de interfaces.** 54 displays + 54 parámetros, cada uno con su comportamiento:
   zoom, presets, MIDI learn, tablas de 128 puntos, medidores con escala en dB. No es difícil, es
   mucho — y es justo donde se va el tiempo.

---

## 4.3 Las tres opciones

| | Qué reutilizas | Orden de magnitud (1 persona, a tiempo completo) | Riesgo |
|---|---|---|---|
| **A. Web UI + agente local** | Codegen Java, gcc y usb4java existentes. El navegador solo dibuja y manda órdenes a un pequeño servicio local | **4–7 meses** | Medio: protocolo agente↔web y paridad de UI |
| **B. Web pura (sin instalar nada)** | Nada de código: reimplementas modelo y codegen en TypeScript, compilas en servidor, USB por WebUSB | **9–15 meses** | Alto: paridad de codegen, drivers, solo Chromium |
| **C. Ksoloti en una Raspberry Pi + noVNC** | Todo tal cual. El navegador es una ventana remota | **Una tarde** | Nulo, pero depende de una Pi encendida |

El corte sano está entre **dibujar** (navegador) y **compilar/subir** (máquina). Cruzar ese corte es
lo que convierte 5 meses en 15.

> Las magnitudes de esta tabla comparan opciones; no son un calendario del proyecto. El plan de
> `docs/06` es una lista ordenada de pasos, sin fechas.

---

## 4.4 Licencia

El patcher es **GPL-3.0**. Un port web es obra derivada: hay que publicar el código del cliente.
Si se ofrece como servicio, la GPL no obliga a liberar el servidor (no es AGPL), pero el cliente sí.
Para un producto cerrado habría que reimplementar formato y codegen desde cero: el formato no es
copyrightable, el código sí.

---

## 4.5 Lo barato que sí merece la pena

| Idea | Orden de magnitud | Qué da |
|---|---|---|
| **Visor de patches** (diagrama + objetos + parámetros, solo lectura) | 2–4 semanas | Documentar y compartir patches. El 80% del valor "web" |
| **Controlador por WebMIDI** | 2–3 semanas | El Core se enumera como dispositivo MIDI class-compliant: un navegador puede mandar CC a un patch que tenga mapeo MIDI. Sin agente ni drivers |
| **Pi + noVNC** | una tarde | Editar desde cualquier sitio, hoy |

---

## 4.6 Conclusión y encaje con la visión definitiva

**No reescribimos el patcher Java de Ksoloti en el navegador.** `Ksoloti.exe` ya resuelve compilar C con `arm-none-eabi-gcc` y subir binarios por USB a la Axoloti Core.

En la visión definitiva de `ABDModular` (`docs/05-vision.md`), el producto **no es un clon web de Ksoloti**, sino un **sintetizador modular nativo de la suite `ABDSynths` (JUCE 9 + `ABDShared` + WebUI embebida)** que guarda sus propios patches completos (`.abdmod` / `.abdbank`) y ofrece **exportadores de grafo desacoplados** a `.axp` (para abrirlos y flashearlos con Ksoloti cuando el patch sea compatible) y a `.pd` (Pure Data).

> **Actualización, 2 de diciembre.** La visión resultó ser otra: un modular propio de la suite, no un
> editor de Ksoloti. Este documento se conserva como referencia del coste de reescribir un editor
> ajeno (que sigue siendo cierto), pero **no es el plan**. Lo que sí se ha tomado de aquí es el corte
> entre *dibujar* y *compilar/subir*: en `ABDModular`, dibujar es barato porque el patch es nuestro, y
> compilar para la placa sigue siendo cosa de Ksoloti.
