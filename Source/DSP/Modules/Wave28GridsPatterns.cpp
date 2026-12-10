// SPDX-License-Identifier: MIT
//
// mi_grids drum patterns, designed for ABD Modular.
//
// The 25 nodes below are generated at compile time from rhythm rules instead of
// copying the tables of the Grids firmware, so this file carries the licence of
// the rest of the project (MIT). The firmware data
// (grids/resources/lookup_tables.py, emitted into grids/resources.cc and
// indexed by drum_map in grids/pattern_generator.cc) is GPL v3 or later, so
// copying it would relicense the whole binary; that is why the nodes are
// rule-generated instead. Each node is 3 tracks x 32 steps of 8-bit step
// levels:
//
//   track 0  kick    X index: sparse quarters -> four on the floor -> broken
//                    figure -> rolling 32nds with ghost notes; the accent is
//                    the first hit of a cell that shrinks with X (2 -> 8: the
//                    top column keeps quarters so the union stays below half
//                    a bar)
//   track 1  snare   Y index: backbeat -> ghost notes -> displaced accents ->
//                    dense 16th offbeats
//   track 2  hat     X index: quarters -> 8ths -> 8ths with 16th offbeats ->
//                    16ths -> 16ths with 32nd ghosts, with the accent ladder
//                    adding a pair of metric positions per column (2 -> 10
//                    accents); Y index adds accents on the offbeats
//
// Levels are 255 (accent), 190 (hit), 96 (soft) and 12 (ghost). The density
// control of the module thresholds these levels, so the ghosts only sound at
// high density and the accents drive `accent_out` (> 192). Both accent layers
// grow towards the dense side of the map (X), so `accent_out` follows X as well
// as Y instead of being dominated by the vertical axis.

#include "Modules/Wave28GridsPatterns.h"

#include <algorithm>
#include <array>

namespace abd::axmod::dsp::grids {
namespace {

using Node = std::array<std::uint8_t, kNodeBytes>;

constexpr std::uint8_t kGhost = 12;
constexpr std::uint8_t kSoft = 96;
constexpr std::uint8_t kHit = 190;
constexpr std::uint8_t kAccent = 255;

constexpr std::uint32_t bits() noexcept { return 0u; }

template <typename... Rest>
constexpr std::uint32_t bits(int first, Rest... rest) noexcept
{
    return (1u << first) | bits(rest...);
}

constexpr std::uint32_t kOddSteps = 0xAAAAAAAAu;
constexpr std::uint32_t kEvenSteps = 0x55555555u;

// ------------------------------------------------------------------- kick ---

constexpr std::uint32_t kickHits(int x) noexcept
{
    switch (x)
    {
        case 0: return bits(0, 16);
        case 1: return bits(0, 8, 16, 24);
        case 2: return bits(0, 6, 8, 16, 22, 24);
        case 3: return bits(0, 3, 6, 10, 16, 19, 22, 26);
        default: return bits(0, 2, 3, 6, 8, 10, 11, 14, 16, 18, 19, 22, 24, 26, 27, 30);
    }
}

// El acento del bombo marca el primer golpe de cada celula, y la celula se
// acorta con X (de medio compas a un 16avo) y vuelve a negras en la ultima
// columna: los acentos crecen de 2 a 8 por compas sin tocar el patron de golpes.
// Con celdas de 2 en x=4 el bombo acentuaria 12 de 32 pasos y, sumado al
// charles, la union de `accent_out` pasaria de medio compas en y=3 y y=4.
constexpr int kickCellSteps(int x) noexcept
{
    constexpr int kCells[5] = { 16, 8, 4, 2, 4 };
    return kCells[std::clamp(x, 0, 4)];
}

constexpr std::uint32_t firstHitPerCell(std::uint32_t hits, int cellSteps) noexcept
{
    std::uint32_t accents = 0u;
    for (int cell = 0; cell + cellSteps <= kTrackSteps; cell += cellSteps)
    {
        const std::uint32_t inCell = hits & (((1u << cellSteps) - 1u) << cell);
        if (inCell != 0u) accents |= inCell & (0u - inCell); // el golpe mas grave de la celula
    }
    return accents;
}

constexpr std::uint32_t kickAccents(int x) noexcept
{
    return firstHitPerCell(kickHits(x), kickCellSteps(x));
}

constexpr std::uint32_t kickGhosts(int x) noexcept
{
    // From the centre onwards the kick keeps 32nd ghost notes between hits.
    return x >= 2 ? kOddSteps : 0u;
}

// ------------------------------------------------------------------ snare ---

constexpr std::uint32_t snareHits(int y) noexcept
{
    switch (y)
    {
        case 0: return bits(8, 24);
        case 1: return bits(8, 14, 24);
        case 2: return bits(6, 8, 14, 22, 24);
        case 3: return bits(3, 11, 12, 19, 26, 27);
        default: return bits(2, 6, 10, 14, 18, 22, 26, 30);
    }
}

// Los acentos de la caja se acumulan con Y: el contratiempo base (8, 24) sigue
// sonando y cada fila suma las posiciones desplazadas de la anterior, de modo
// que el numero de pasos acentuados nunca baja al avanzar por el eje.
constexpr std::uint32_t snareAccents(int y) noexcept
{
    std::uint32_t accents = bits(8, 24);
    if (y >= 3) accents |= bits(11, 26);
    if (y >= 4) accents |= bits(6, 22);
    return accents;
}

constexpr std::uint32_t snareGhosts(int y) noexcept
{
    switch (y)
    {
        case 0: return 0u;
        case 1: return bits(15);
        case 2: return bits(3, 11, 15, 23);
        case 3: return bits(1, 9, 17, 25);
        default: return kOddSteps;
    }
}

// -------------------------------------------------------------------- hat ---

// Peso metrico de un paso par: cuantas veces cabe su subdivision en el compas
// (la negra 0 vale un compas entero para liderar siempre la escalera).
constexpr int hatStepWeight(int step) noexcept
{
    if (step == 0) return 32;
    int weight = 1;
    for (int s = step; (s & 1) == 0; s >>= 1) weight <<= 1;
    return weight;
}

// Rango metrico de un paso par (0 = el mas fuerte), con desempate por el paso
// mas grave. La capa de acento del charles coge los primeros `2 + 2 * x`
// rangos: negras (0, 16), medios (8, 24), contratiempos (4, 12, 20, 28) y
// 16avos. Asi el acento crece en cada columna -2, 4, 6, 8 y 10 de 32 pasos-
// sin llegar a marcar medio compas, que es lo que dejaria `accent_out` alto la
// mitad del tiempo y sin distinguir acentos.
constexpr int hatAccentRank(int step) noexcept
{
    const int weight = hatStepWeight(step);
    int rank = 0;
    for (int other = 0; other < kTrackSteps; other += 2)
    {
        if (other == step) continue;
        const int otherWeight = hatStepWeight(other);
        if (otherWeight > weight || (otherWeight == weight && other < step)) ++rank;
    }
    return rank;
}

constexpr std::uint8_t hatLevel(int x, int y, int s) noexcept
{
    const bool onBeat = (s % 8) == 0;
    const bool offBeat = (s % 8) == 4;
    const bool sixteenth = (s % 4) == 1;
    const bool even = (s % 2) == 0;

    // Los golpes nacen sin acento: la capa de acento la decide la escalera, asi
    // que el numero de acentos por compas sigue exactamente a X.
    std::uint8_t level = 0;
    switch (x)
    {
        case 0: level = even ? (onBeat ? kHit : kSoft) : 0; break;
        case 1: level = even ? (onBeat ? kHit : kSoft) : (sixteenth ? kGhost : 0); break;
        case 2: level = even ? kHit : (sixteenth ? kHit : 0); break;
        case 3: level = even ? kHit : kSoft; break;
        default: level = even ? kHit : kGhost; break;
    }
    // La escalera de acento suma un par de posiciones por columna y solo toca
    // pasos pares, donde el charles siempre tiene nota: los fantasmas de las
    // subdivisiones impares nunca suben a acento.
    if ((s % 2) == 0 && hatAccentRank(s) < 2 + 2 * x) level = kAccent;
    if (y >= 2 && offBeat) level = kAccent;
    if (y >= 3 && sixteenth) level = std::max(level, kSoft);
    if (y >= 4 && onBeat) level = kAccent;
    return level;
}

// ------------------------------------------------------------------- node ---

constexpr std::uint8_t levelFrom(std::uint32_t hits, std::uint32_t accents,
                                 std::uint32_t ghosts, int s) noexcept
{
    const std::uint32_t bit = 1u << s;
    if (accents & bit) return kAccent;
    if (hits & bit) return kHit;
    if (ghosts & bit) return kGhost;
    return 0;
}

constexpr Node buildNode(int x, int y) noexcept
{
    Node node{};
    for (int s = 0; s < kTrackSteps; ++s)
    {
        node[0 * kTrackSteps + s] = levelFrom(kickHits(x), kickAccents(x), kickGhosts(x), s);
        node[1 * kTrackSteps + s] = levelFrom(snareHits(y), snareAccents(y), snareGhosts(y), s);
        node[2 * kTrackSteps + s] = hatLevel(x, y, s);
    }
    return node;
}

constexpr std::array<Node, kNodeCount> buildNodes() noexcept
{
    std::array<Node, kNodeCount> nodes{};
    for (int x = 0; x < 5; ++x)
        for (int y = 0; y < 5; ++y)
            nodes[x * 5 + y] = buildNode(x, y);
    return nodes;
}

constexpr std::array<Node, kNodeCount> kNodes = buildNodes();

static_assert(kNodes[0].size() == static_cast<std::size_t>(kNodeBytes),
              "a Grids node must hold three tracks of 32 steps");

} // namespace

// The map is a constant pointer table into kNodes: node (x, y) is the entry
// [x][y], so the bilinear read of the module interpolates between neighbouring
// feels (more density towards X, more syncopation towards Y).
const std::uint8_t* const kGridsDrumMap[5][5] = {
    { kNodes[0].data(), kNodes[1].data(), kNodes[2].data(), kNodes[3].data(), kNodes[4].data() },
    { kNodes[5].data(), kNodes[6].data(), kNodes[7].data(), kNodes[8].data(), kNodes[9].data() },
    { kNodes[10].data(), kNodes[11].data(), kNodes[12].data(), kNodes[13].data(), kNodes[14].data() },
    { kNodes[15].data(), kNodes[16].data(), kNodes[17].data(), kNodes[18].data(), kNodes[19].data() },
    { kNodes[20].data(), kNodes[21].data(), kNodes[22].data(), kNodes[23].data(), kNodes[24].data() },
};

} // namespace abd::axmod::dsp::grids
