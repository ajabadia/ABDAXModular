# Sample Player

One-shot player with four deterministic banks generated in `prepare()` with no allocations in `process()`. Ports: `trig`, `pitch_cv`, `start_cv`, `out`. Parameters: `bank`, `pitch`, `start`, `decay`, `reverse`.

The Ksoloti index contains `table/play` and `play pitch loop`, but neither covers bank, start, decay and reverse together. The profile is therefore `desktop_only`.
