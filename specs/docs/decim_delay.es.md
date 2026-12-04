# Decim Delay

Delay lo-fi que suena a sampler antiguo: repeticiones degradadas, con menos ancho de banda y un ligero crujido digital. Ideal para dub, electro y texturas rotas.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio procesado.

## Parametros

- `mix`: balance seco/humedo.
- `time`: tiempo base del retardo.
- `downsample`: reduce la tasa de muestreo y añade aspereza.
- `bit_reduce`: reduce la profundidad de bits para un grano mas sucio.
- `cutoff`, `resonance`: filtro en el camino del delay para oscurecer o afinar las repeticiones.
- `feed_l`, `feed_r`: realimentacion independiente por canal.
- `filter_type`: Lowpass, Highpass, Bandpass o Notch.
- `factor_l`, `factor_r`: multiplicador ritmico de 1/4 a 3x por canal.
- `decimate_pre`: decimacion antes del bucle (Pre) o a la salida (Post).

## Notas

Con `mix` alto y `bit_reduce` bajo obtienes ecos de cinta gastada; con `downsample` alto, un caracter de sampler de 8 bits. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/decim_delay`.
