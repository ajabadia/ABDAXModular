# Turing Sequence

Es un registro de bits que rota con cada reloj y decide la nota según su contenido. Con `prob` a cero el bucle se repite para siempre y funciona como un secuenciador fijo; al subirla, de vez en cuando un bit se invierte y la melodía cambia sola sin perder el hilo. `length` decide cuántos pasos caben en la vuelta, `scale` y `range` eligen las notas disponibles y `prob_cv` permite inclinar esa balanza en directo, de un riff cerrado a una variación infinita.
