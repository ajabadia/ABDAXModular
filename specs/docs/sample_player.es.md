# Sample Player

Reproductor de one-shots con cuatro bancos deterministicos generados en `prepare()` sin asignaciones en `process()`. Puertos: `trig`, `pitch_cv`, `start_cv`, `out`. Parametros: `bank`, `pitch`, `start`, `decay`, `reverse`.

El indice Ksoloti contiene `table/play` y `play pitch loop`, pero ninguno cubre bank, start, decay y reverse a la vez. Por eso el perfil es `desktop_only`.
