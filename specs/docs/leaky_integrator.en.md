# Leaky Integrator

A leaking integrator: it adds up what arrives sample by sample and loses a little on each step, so a short pulse becomes a long ramp and a voltage that rises stays where it stops rising. With the input at zero the output drifts back to the centre on its own, which makes it the cheapest way to invent envelopes from gates and voltages, launch note glissandos or let a filter climb by itself while a key is held.
