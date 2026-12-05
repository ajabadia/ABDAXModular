# Leaky Integrator

Integrador con fuga: suma lo que entra muestra a muestra y pierde un poco en cada paso, de modo que un pulso breve se convierte en una rampa larga y un voltaje que sube se queda donde deja de subir. Con la entrada a cero la salida vuelve sola al centro, así que es la forma más barata de inventar envolventes con compuertas y voltajes, lanzar glissandos de nota o hacer que un filtro suba solo mientras dura una pulsación.
