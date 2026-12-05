# Ana Kick

A single-voice analog kick. Each trigger resets a sine whose frequency drops fast: `punch` sets how aggressive that drop is, `decay` how long the tail lasts and `tune` the base note. Before the output, a polynomial saturation stage (x - x³/3 style) rounds the peaks, and `drive` pushes into it while `sat` sets how much of the shaped signal is kept, giving the compact, glued thump of the classic drum machines. `pitch_cv` transposes each hit from a sequencer, so a pattern can follow the bass line without retuning by hand.
