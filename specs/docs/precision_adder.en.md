# Precision Adder

Adds three control voltages without surprises. Each input has its own gain (`gain_a`, `gain_b`, `gain_c`) from -2 to 2, so it can be attenuated, inverted or doubled before summing, and `offset` adds a fixed voltage to the result. It is the tool for joining a 1V/oct line with a transpose, combining two envelopes ahead of a filter or injecting an exact calibration into a tuning chain: the operation is a direct sum over the samples that only clips at the end, so what goes in range comes out with the precision it went in with. `sum` carries A + B + C + offset.
