# Ana Kick

Bombo analógico de una sola voz. Cada disparo reinicia un seno cuya frecuencia cae rápido: `punch` fija la agresividad de esa caída, `decay` la duración de la cola y `tune` la nota base. Antes de la salida, una etapa de saturación polinómica (estilo x - x³/3) redondea los picos, y `drive` empuja hacia ella mientras `sat` decide cuánto de la señal moldeada se conserva, lo que da el golpe compacto y pegado de las cajas de ritmos clásicas. `pitch_cv` transporta cada golpe desde un secuenciador, así que un patrón puede seguir la línea de bajo sin afinar a mano.
