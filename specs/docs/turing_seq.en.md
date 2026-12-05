# Turing Sequence

It is a shift register that rotates with every clock and picks the note from its contents. With `prob` at zero the loop repeats forever and works as a fixed sequencer; as you raise it, a bit flips now and then and the melody drifts on its own without losing the thread. `length` sets how many steps fit in a lap, `scale` and `range` choose the available notes and `prob_cv` tilts that balance live, from a locked riff to an endless variation.
