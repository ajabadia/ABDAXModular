# MI Plaits · Ksoloti Desktop

## Resumen

Los 24 modelos del macro oscilador Plaits, en el orden de su registro de motores: VCF analogico, distorsion de fase, seis operadores A/B/C, terreno de onda, maquina de cuerdas, chiptune, analogico, plegado, FM de dos operadores, granular, aditivo, wavetable, acorde, voz, enjambre, ruido, particulas, cuerda, modal, bombo, caja y charles. El LPG interno sigue gobernado por `lpg_decay`.

## Flujo de Senal

CV de 1V/oct a `v_oct` y disparo a `trig`; `harmonics`, `timbre` y `morph` aceptan CV por `harm_cv`, `timbre_cv` y `morph_cv`. Salidas `out` y `aux` (audio).

## Consejos

- `model` cambia de motor: prueba cada valor antes de buscar el sonido en los otros controles.
- Sube `timbre` para abrir el modelo; `lpg_decay` va de un golpe seco (0) a una cola de unos 300 ms (127), y con la puerta abierta el LPG se mantiene.
- `aux` suele llevar una segunda voz o el suboscilador: mezclala con `out` para engordar. `voices` limita la polifonia del parche (1-16, 16 por defecto): acorde, particulas, cuerda y modal se quedan en 8 voces, bombo y caja en 4, y el resto llega a 16; recortar voces no cambia el timbre de las que suenan.

## Port del firmware

Los 24 motores son el codigo original de Plaits, no aproximaciones: `plaits::Voice`, `resources.cc` y el `stmlib` minimo estan vendorizados en `Source/DSP/Vendor`, y el modulo solo traduce puertos, parametros y puerta al contrato del firmware. El comparador de referencia (`refcmp`) renderiza el mismo parche con el firmware y con este modulo: los 24 modelos coinciden muestra a muestra (correlacion 1,000 y 0,0 dB de diferencia, fijando la semilla del generador aleatorio en ambos).

El firmware esta escrito para 47 872,34 Hz, asi que el modulo renderiza internamente a esa frecuencia y remuestrea a la del proyecto: el tono, los filtros y las envolventes no dependen del rate del host. Por encima de 47 872,34 Hz el remuestreo es interpolacion lineal; por debajo, como a 44,1 kHz, pasa por un sinc enventanado polifasico de 32 etapas con el corte al 90 % del Nyquist del host, que baja el plegado de 22-24 kHz de ~0 dB a entre -18 y -40 dB. El test `testPlaitsResampleAliasing` vigila ese plegado a 44,1 kHz y falla si sube de -12 dB. La puerta alimenta `level` y `trigger` a la vez, de modo que el LPG abre mientras el cable esta alto y decae al soltarlo.

El estado del modulo es de 718 KB: 16 voces de `plaits::Voice` mas la arena de trabajo de cada una (el firmware libera esa arena antes de iniciar cada motor, asi que el pico por voz es el del motor mas grande). Coste medido con la puerta abierta (`PLAITS_MODEL`, 500 bloques): de 2,6 % (chiptune) a 24,3 % (acorde). Cada motor tiene un techo de voces (`modelVoiceCeiling`), declarado en el campo `polyphonyCeilings` del manifiesto (`specs/modules/mi_plaits.module.json`, un valor por modelo) y no cableado en el DSP: acorde, particulas, cuerda y modal se quedan en 8, bombo y caja en 4 y el resto llega a 16, asi que una instancia de acorde no pasa del 24,3 % aunque el parche pida 16; con su techo, particulas mide 13,3 %, cuerda 14,2 %, modal 12,6 %, bombo 9,5 % y caja 4,5 %. El parametro `voices` recorta ademas cuantas voces se procesan sin tocar el timbre de las que quedan: con 4 el acorde baja al 12,6 % y con 1 al 3,2 %, y en monofonia la salida es identica bit a bit con cualquier limite.

## Nota Ksoloti

`desktop_only`: no existe objeto Ksoloti equivalente, y el puerto completo no cabe en su presupuesto de RAM. El DSP es el firmware de Plaits vendorizado (`plaits::Voice`, `resources.cc` y el `stmlib` minimo), con los 24 motores y el LPG originales: sin tablas generadas ni parches codificados. Renderiza a 47 872,34 Hz y remuestrea al rate del proyecto.
