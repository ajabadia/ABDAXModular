# Drum Synth

Dos voces de percusión en un módulo. La membrana es un cuerpo senoidal con caída de tono cuya profundidad depende de `m_decay` y cuya intensidad llega por `vel`; el canal de ruido es una ráfaga filtrada que moldea `s_decay`. `mix` cruza de uno a otro, así que el mismo módulo cubre bombo (toda membrana), tom (membrana con cola más larga) y caja o clap (casi todo ruido). `m_tune` y `s_tune` desplazan cada canal en semitonos y `pitch` desplaza el golpe completo desde el secuenciador, lo que permite montar un kit que siga la tonalidad del tema.
