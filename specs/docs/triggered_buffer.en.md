# Triggered Buffer

Triggered micro-loop: every time the trigger input rises above zero, it takes the average of the input since the last trigger, stores it in a 1024-sample circular buffer, and outputs the oldest stored sample smoothed over four steps. This builds a tape-style delay or pitch change on trigger with no dynamic memory.