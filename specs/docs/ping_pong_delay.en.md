# Ping Pong Delay

A delay where every repeat changes channel. The right input feeds the left line and the left input feeds the right one, so the echo bounces from one speaker to the other instead of piling up in the same place. `time` sweeps from five milliseconds to nearly seven tenths of a second, `feedback` sets how many times the tail comes back (up to 0.95, close to the runaway point) and `tone` darkens each pass with a gentle filter so the tail fades like tape. `mix` blends dry and wet; halfway you hear the original signal with the stereo tail alongside it.
