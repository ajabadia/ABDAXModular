# Random Step

Pseudo-random step generator: every trigger shifts an internal register and decides whether that step fires or stays quiet, cycling through a long pattern that never quite repeats. `Reset` returns to the first step and `Load` writes the value arriving at `Load CV` into the register, so you can come back to a pattern you liked. Good for unpredictable rhythms, fills and variations over a fixed sequence. Works with Ksoloti 1.1.0 and with the desktop rack.
