# Drum Synth

Two percussion voices in one module. The membrane is a sine body with a pitch drop whose depth follows `m_decay` and whose intensity comes from `vel`; the noise channel is a band-limited burst shaped by `s_decay`. `mix` crossfades between them, so the same module covers kick (all membrane), tom (membrane with longer decay) and snare or clap (mostly noise). `m_tune` and `s_tune` move each channel in semitones and `pitch` offsets the whole hit from the sequencer, which makes it easy to build a kit that follows the song key.
