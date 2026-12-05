# Karplus String

A real string, simulated with a delay loop and a filter: each trigger at `trig` fills the memory with a breath of noise and the echo that returns is tuned until it sounds like a plucked string. `damping` decides how much brightness it loses on each lap, `brightness` makes the attack hard or sweet and `decay` stretches the resonance. The `v_oct` input follows the one-volt-per-octave standard, so you can play it from a keyboard, a sequencer or any melodic CV.
