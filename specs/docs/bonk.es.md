# bonk - Ksoloti Desktop

## Resumen

Detector de ataques y transientes sobre audio real con pulso de disparo, velocidad retenida y envolvente rapida.

## Flujo de Senal

Analiza `in` segun `thresh`, `min_time` y `mask` para emitir `trig`, `vel` y `env`.

## Consejos

- Sube `thresh` si hay demasiados falsos disparos por ruido de fondo.
- Usa `min_time` para evitar rebotes en redobles o ataques largos.
- Conecta `trig` a envolventes y `vel` al filtro o VCA.
