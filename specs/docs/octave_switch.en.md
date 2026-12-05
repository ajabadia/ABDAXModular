# Octave Switch

Transposes a pitch signal by whole octaves. `up` and `down` add or subtract up to three octaves each and `shift_cv` lets another module move the transposition: that CV is rounded to the nearest octave, so a sequencer can jump registers without going a single cent out of tune. With `smooth` at zero the change is instant, and raising it slides the jump with a time constant of up to a quarter of a second, giving a clean glissando between registers. The output is limited to ±10 V so neither extreme pushes the oscillator past its useful range.
