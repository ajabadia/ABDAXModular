# 01 · Hardware, árbol de 2020 y Ksoloti

Todo lo de este documento está **verificado en esta máquina**, no leído en una web.

Leyenda: `[V]` verificado ejecutando o leyendo código · `[D]` dato de documentación oficial · `[?]` sin verificar.

---

## 1.1 La placa

**Axoloti Core rev1.2** (el esquemático está en `_RESOURCES\axoloti\axoloti-core-sch-v12.pdf`).

| | |
|---|---|
| MCU | STM32F427, 168 MHz, Cortex-M4F |
| Códec | ADAU1961 (24 bit / 96 kHz de fábrica) |
| SDRAM | **8 MB**, mapeados en `0xC0000000` `[V]` |
| Audio útil | 48 kHz, bloques de 16 muestras → 0,33 ms por bloque |
| Latencia total | ≈2 ms (bloque + USB) `[D]` |
| E/S | 2 in + 2 out en jacks 6,35 mm, auriculares 3,5 mm, MIDI DIN in/out, micro-USB, USB-A host |
| Alimentación | USB |

Los 8 MB son el número que más va a aparecer: es la diferencia real con una Ksoloti Core v0.7
(32 MB) y la causa de que un patch grande funcione allí y no aquí.

`firmware/sdram.c`, `memTest()`:

```c
#if defined(BOARD_KSOLOTI_CORE)
  int memSize = 0x02000000; // 32MB
#elif defined(BOARD_AXOLOTI_CORE)
  int memSize = 0x00800000; // 8 MB
#endif
```

---

## 1.2 El árbol de 2020 (se queda como referencia)

`_RESOURCES\axoloti\axoloti-master` es el snapshot del `master` upstream de 2020, identificado
como `46f6e4b` (**13 de febrero de 2020**) al compararlo con GitHub. `[D]`

Aviso: ese árbol **no conserva `.git` propio**. Está importado como ficheros dentro del repositorio
del workspace (`D:\desarrollos\ABDSynths`, rama `workspace-history`), así que el hash no se puede
verificar desde el propio árbol: no hay historia que mirar. Lo que sí se ve es que es el código de
la era 1.0.12 (`TargetMenu.java` ofrece "Flash downgrade to 1.0.12"). `[V]`

- Último push upstream: 27 de abril de 2020. Foro y web originales cerrados; 86 issues abiertas. `[D]`
- Java 8 + **JavaFX** (retirado de la JDK desde la 11).
- ChibiOS 19.1.3 descargado desde OSDN, que ya no existe.
- Submódulo `elfloader` y toolchain `gcc-arm-none-eabi-7-2018-q2`.

**Por qué no se resucita:** cada uno de esos puntos es un trabajo de arqueología sin recompensa.
El fork ya hizo ese trabajo. Restaurar 2020 cuesta más que instalar Ksoloti, y el resultado sería
peor (sin Java 21, sin FlatLaf, sin las correcciones del fork).

Se conserva por dos motivos concretos: **tus patches `.axp` de 2020** y el árbol `archive/` con
objetos experimentales que no están en las librerías oficiales.

---

## 1.3 Ksoloti

| | |
|---|---|
| Repo | `github.com/ksoloti/ksoloti`, creado 2023-12-20, GPL-3.0 |
| `master` clonado | `27530cde`, 3 de julio de 2026 `[V]` |
| Último push | 16 de octubre de 2026 `[D]` |
| Tag más reciente | `1.2.0` (30 de junio de 2026), **sin paquete publicado** `[V]` |
| Paquete usado | **1.1.0**, compilado el 2 de febrero de 2026, `1.1.0-0-g6dd3e7df` `[V]` |
| Actividad | 51 estrellas, 1 issue abierta · **mantenedor único** (`sebiik`) |

Riesgo real: un solo mantenedor. Mitigación: GPL-3.0 con el árbol completo disponible, así que
si el proyecto se para, el código sigue siendo utilizable y forkeable. Ya está clonado.

---

## 1.4 Qué se instaló y dónde

```
D:\desarrollos\ABDSynths\_RESOURCES\ksoloti\
├─ ksoloti-1.1.0\        500 MB · 3.327 ficheros  ← el patcher que se usa
│  ├─ Ksoloti.exe
│  ├─ Ksoloti.jar
│  ├─ jre\               Zulu 21.0.7 (no hace falta Java en el sistema)
│  ├─ platform_win_x64\  arm-none-eabi-gcc 9-2020-q2, make 4.3, dfu-util, zadig-2.8.exe
│  ├─ firmware\          fuentes del firmware
│  └─ chibios\
├─ ksoloti-master\       117 MB (con .git) · HEAD 27530cde  ← fuente para leer y tocar
├─ ksoloti_patcher-windows_x64-1.1.0.zip   186,4 MB  ← se puede borrar
└─ LEEME.md              guía de uso, rescue mode y compilación
```

Y aparte, las librerías que el patcher descarga solo en el primer arranque:

```
C:\Users\ajaba\ksoloti\1.1.0\     68 MB · 3.168 .axo · 990 .axp
├─ axoloti-factory\     518 objetos + 73 patches de ayuda   (el núcleo de siempre)
├─ axoloti-contrib\   2.474 objetos + 908 patches           (la comunidad)
├─ ksoloti-objects\     155 objetos + 8 patches             (nuevos del fork)
└─ ksoloti-contrib\      21 objetos + 1 patch
```

**Este dato importa para la visión del proyecto**: el catálogo ya existe. No hay que "conseguir
todos los módulos necesarios" — hay 3.168 escritos, probados y con patch de ayuda. El problema,
si existe, es otro.

---

## 1.5 Qué se validó antes de escribir esto

| Prueba | Resultado |
|---|---|
| Compilar el patcher desde fuente (`ant jar`) | **BUILD SUCCESSFUL** en 54 s · 451 fuentes Java · `Ksoloti.jar` 14,9 MB · **0 referencias a JavaFX** `[V]` |
| Arrancar el jar | Resuelve Home, Firmware, Platform y Libraries; solo falla en headless (GUI) y por librerías no descargadas `[V]` |
| Compilar el firmware para tu placa | `make BOARDDEF=BOARD_AXOLOTI_CORE` → `axoloti.elf` 5,7 MB y `axoloti.bin` **583,6 KB**, sin errores `[V]` |
| Toolchain | GCC 9-2020-q2 + make 4.3, ambos dentro del paquete `[V]` |
| Librerías | descargadas y contadas (tabla de arriba) `[V]` |
| Placa física | **no probada todavía** — pendiente de conectar y flashear |

El build de firmware en Windows necesita herramientas POSIX (`sh`, `egrep`, `mkdir`). Funcionó
añadiendo `C:\Program Files\Git\usr\bin` al `PATH`, sin instalar MSYS2.

---

## 1.6 Compatibilidad real con Axoloti Core

No es "100% compatible" en el sentido de marketing. Es **soporte oficial de tu placa dentro del
mismo proyecto**, con estas diferencias verificadas en código:

| | Axoloti Core (tu placa) | Ksoloti Core v0.7 |
|---|---|---|
| Boarddef | `BOARD_AXOLOTI_CORE` | `BOARD_KSOLOTI_CORE` |
| SDRAM | 8 MB | 32 MB |
| Pines/headers extra | no | sí |
| Audio/MIDI en placa | jacks + DIN soldados | headers (jacks opcionales) |
| Nº de placas por instancia | 1 (o Axoloti o Ksoloti, no ambas) | 1 |

Consecuencias prácticas:

1. **Un patch grande puede no caber.** No es incompatibilidad, es memoria. Se manifiesta al cargar.
2. **Objetos que usen pines nuevos** de la Ksoloti no hacen nada aquí. Audio, MIDI, GPIO clásicos y
   SD sí funcionan.
3. **Hay que reflashear una vez.** Tu placa tiene firmware Axoloti 2.0; el patcher 1.1.0 habla otro
   protocolo y pedirá actualizar. Después reporta `1.1.0.0`.
4. **Es de ida.** Volver a 1.0.12 exige reflashear.
5. **Los `.axp` guardados con 1.1.0 no abren en 1.0.12.** Los de 2020 sí abren en 1.1.0.

Lo que tu placa tiene y una Ksoloti v0.7 no: jacks de audio, MIDI DIN, salida de auriculares y
8 agujeros M3. Para uso standalone es la más cómoda de las dos.

---

## 1.7 Lo que solo puedes hacer tú

1. Doble clic en `ksoloti-1.1.0\Ksoloti.exe`. El primer arranque ya descargó las librerías.
2. `Preferences → Firmware mode → Axoloti Core`. Una sola vez.
3. Conectar la placa por USB y `Board → Select Device`.
4. Si no responde: encender con **S1** pulsado (Rescue Mode), `zadig-2.8.exe` →
   `Options → List All Devices` → `STM32 BOOTLOADER` → WinUSB → `Board → Firmware → Flash (Rescue)`
   → esperar LED verde fijo.

Detalle completo en `_RESOURCES\ksoloti\LEEME.md`.
