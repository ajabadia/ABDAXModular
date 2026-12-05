# Triggered Buffer

Micro-bucle disparado por trigger: cada vez que la entrada de disparo sube por encima de cero, toma el promedio de la entrada desde el último disparo, lo guarda en un buffer circular de 1024 muestras y entrega por la salida la muestra más antigua suavizada en cuatro pasos. Así se puede construir un delay de cinta o un cambio de tono por disparo sin memoria dinámica.