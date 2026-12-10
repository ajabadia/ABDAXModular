// SPDX-License-Identifier: MIT
//
// Grids-style drum-pattern map for the mi_grids module.
//
// Original patterns designed for ABD Modular: 25 nodes x 3 tracks x 32 steps of
// 8-bit step levels, built at compile time from rhythm rules (no data copied
// from the Grids firmware).
//
// Licence: the firmware pattern data (grids/resources/lookup_tables.py, emitted
// into grids/resources.cc and indexed by the drum_map table of
// grids/pattern_generator.cc) is GPL v3 or later, while this project is MIT, so
// it cannot be copied here: only the topology of the module is reproduced
// (3 tracks x 32 steps per node, 5x5 map read bilinearly).
//
// The 5x5 map keeps the topology of the module: the X
// index moves from a sparse kick-led figure to a dense hi-hat figure and also
// tightens both accent grids, while the Y index adds syncopation on the snare
// plus offbeat accents on the hat.
//
// Node layout: 96 bytes = track 0 (kick) 32 steps, track 1 (snare) 32 steps,
// track 2 (hat) 32 steps. Levels: 255 accent, 190 hit, 96 soft, 12 ghost.

#ifndef ABD_AXMOD_DSP_MODULES_WAVE28GRIDSPATTERNS_H
#define ABD_AXMOD_DSP_MODULES_WAVE28GRIDSPATTERNS_H

#include <cstdint>

namespace abd::axmod::dsp::grids {

inline constexpr int kNodeCount = 25;
inline constexpr int kNodeBytes = 96;
inline constexpr int kTrackSteps = 32;

// 5x5 map of node pointers indexed by [x >> 6][y >> 6]. Every pointer refers to
// one 96-byte node of the pattern set (read-only constant data, no allocation).
extern const std::uint8_t* const kGridsDrumMap[5][5];

} // namespace abd::axmod::dsp::grids

#endif // ABD_AXMOD_DSP_MODULES_WAVE28GRIDSPATTERNS_H
