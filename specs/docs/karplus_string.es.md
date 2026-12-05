# Karplus String

Una cuerda de verdad, simulada con un bucle de retardo y un filtro: cada disparo en `trig` llena la memoria con un soplo de ruido y el eco que vuelve se afina hasta sonar a cuerda pulsada. `damping` decide cuánto brillo pierde en cada vuelta, `brightness` hace el ataque duro o dulce y `decay` alarga la resonancia. La entrada `v_oct` sigue la norma de un voltio por octava, así que puedes tocarla desde un teclado, un secuenciador o cualquier CV melódico.
