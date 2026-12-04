# Oscilador Vocal

Oscilador de formantes que canta vocales. Un tren de pulsos con bordes suavizados excita una camara resonante que sigue la afinacion, y el mando de vocal decide si suena a A, E, I, O o U.

## Puertos

- `pitch`: afinacion en voltios por octava (0 V = Do central).
- `vowel_cv`: recorre las vocales con una lfo o una envolvente.
- `formant_cv`: abre o cierra la resonancia de la camara.
- `out`: audio del oscilador.

## Parametros

- `vowel`: posicion base entre las cinco vocales.
- `formant`: desplazamiento base del formante, de grave a nasal.
- `fine`: desafinado fino en cents para coros y capas.

## Notas

Un solo oscilador suena a voz sintetica; dos instancias con `fine` opuesto y vocales distintas suenan a coro. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/vox_osc`.
