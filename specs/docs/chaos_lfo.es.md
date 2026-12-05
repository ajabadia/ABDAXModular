# Chaos LFO

Genera tres voltajes que nunca se repiten del todo a partir de un atractor caótico. No son ondas fijas: se mueven como algo vivo, con acelerones y pausas, y por eso un filtro que los sigue parece respirar en lugar de oscilar. `rate` marca la velocidad general y `chaos` decide cuánto se desvía el recorrido de un ciclo predecible; `damp` frena las sacudidas más bruscas. Las salidas `x`, `y` y `z` están relacionadas entre sí, así que puedes mover tres destinos distintos con un solo generador.
