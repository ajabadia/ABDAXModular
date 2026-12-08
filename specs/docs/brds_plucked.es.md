# Brds Plucked · Ksoloti Portátil

## Resumen

Portatil: Tres cuerdas Karplus-Strong solapadas, como el PLUK de Braids. `strike` excita una cuerda nueva con ruido filtrado por la posicion de pulsacion (`color`), `pitch` fija la longitud (una octava por encima de la nota) y `timbre` el sostenido y el brillo.

## Flujo de Senal

- CV de pitch al inlet `pitch` (1V/oct, semitonos).
- CV de timbre al inlet `timbre` (0-127, sostenido y brillo: bajo amortigua y apaga, alto deja la cuerda larga).
- CV de color al inlet `color` (0-127, posicion de pulsacion).
- Compuerta al inlet `strike`: cada subida pulsa la cuerda.
- Salida `wave` (audio bipolar).

## Consejos

- `timbre` alto deja cuerdas largas y brillantes; bajo las apaga como un mute.
- Cambia `color` para mover el punto de pulsacion y el timbre nasal.
- Cada `strike` toma la siguiente de las tres cuerdas: los redobles se solapan.

## Nota Ksoloti

- `portable`: el objeto `osc/brds/plucked` se exporta desde Ksoloti 1.1.0 con el mismo caracter.
- Cada voz mantiene tres lineas de 1024 muestras (una por cuerda) y un cursor con sobremuestreo; no reserva memoria en `process()`.
- Desviacion deliberada: cada `strike` limpia la linea antes de excitarla. El original conserva las muestras del golpe anterior fuera de la zona excitada; aqui el ataque no depende de las tres pulsaciones previas.
