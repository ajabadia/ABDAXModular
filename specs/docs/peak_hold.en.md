# Peak Hold

Keeps the highest value of a voltage and lets it fall slowly. While `in` rises the output follows instantly; once the input drops, the held value fades with a time constant set by `decay`, from two milliseconds to three seconds. `threshold` cuts the tail: as soon as the held value drops below it the output goes to zero, so it never leaves a floating residue quietly modulating a VCA or filter. `reset` clears the peak at once, handy for restarting the reading every bar. It is how a short trigger or a fast sweep becomes a steady voltage usable as a modulation envelope.
