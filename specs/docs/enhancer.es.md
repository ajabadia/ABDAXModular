# Realzador Espectral

Excitador psicoacustico de tres bandas que da presencia y aire sin subir el nivel global. Perfecto al final de la cadena para que una mezcla se lea mejor en altavoces pequenos.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio procesado.

## Parametros

- `out_gain`: nivel de salida.
- `spread`: ensanchamiento estereo.
- `bass_gain`, `bass_freq`: estante de graves para dar peso o limpiar el fondo.
- `mid_gain`, `mid_q`: campana de medios para adelantar voces e instrumentos.
- `hi_gain`, `hi_freq`: agudos armonicos que aportan brillo y detalle.
- `solo`: escucha solo la banda media para ajustar con precision.

## Notas

Sube `hi_gain` poco a poco: el excitador genera armonicos nuevos y puede cansar si se abusa. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/enhancer`.
