# Octave Switch

Transporta una señal de afinación en octavas enteras. `up` y `down` suman o restan hasta tres octavas cada uno y `shift_cv` permite mover el transporte desde otro módulo: ese CV se redondea a la octava más cercana, así que un secuenciador puede saltar de registro sin desafinar ni un centavo. Con `smooth` a cero el cambio es instantáneo, y al subirlo el salto se desliza con una constante de hasta un cuarto de segundo, lo que da un glissando limpio entre registros. La salida se limita a ±10 V para que ningún extremo mande al oscilador fuera de su rango útil.
