# Puerta de Ruido / Ducker

Puerta de ruido estereo con tres caracteres: Gate para silenciar entre frases, Transient para conservar el ataque y Ducker para bajar la senal cuando entra otra fuente. Limpia tomas y da pegada.

## Puertos

- `in_l`, `in_r`: audio de entrada.
- `out_l`, `out_r`: audio procesado.

## Parametros

- `threshold`: nivel de apertura.
- `range`: atenuacion cuando la puerta esta cerrada.
- `attack`, `release`, `hold`: tiempos de la envolvente.
- `punch`: refuerzo de transitorios en modo Transient.
- `mode`: Gate, Transient o Ducker.

## Notas

En modo Ducker sube `threshold` hasta que la musica de fondo se aparte sin bombear. Funciona en escritorio (VST3/Standalone) y en hardware Ksoloti/Axoloti mediante el objeto `abdsynths/noise_gate`.
