# Chaos LFO

It produces three voltages that never quite repeat, driven by a chaotic attractor. They are not fixed waves: they move like something alive, with surges and pauses, which is why a filter following them seems to breathe instead of oscillate. `rate` sets the overall speed and `chaos` decides how far the path strays from a predictable cycle; `damp` calms the sharpest jolts. The `x`, `y` and `z` outputs are related to each other, so one generator can move three different destinations.
