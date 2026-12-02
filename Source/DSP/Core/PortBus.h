#pragma once

#include <algorithm>
#include <array>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <cstring>
#include <type_traits>

namespace abd::axmod::dsp {

inline constexpr std::size_t kSubBlockSize = 16;
inline constexpr std::size_t kMaxPolyVoices = 16;

// Fixed-size polyphonic port buffer: 16 channels x 16 samples, zero heap allocations.
struct PortBus
{
    alignas(32) float data[kMaxPolyVoices][kSubBlockSize]{};
    std::uint32_t activeChannels{1};
    std::uint32_t reserved_[7]{};

    void clear() noexcept
    {
        std::memset(data, 0, sizeof(data));
        activeChannels = 1;
    }

    void copyFrom(const PortBus& src) noexcept
    {
        std::memcpy(data, src.data, sizeof(data));
        activeChannels = src.activeChannels;
    }

    static float sanitizeSample(float v) noexcept
    {
        return std::isfinite(v) ? v : 0.0f;
    }
};

static_assert(std::is_trivially_copyable_v<PortBus>, "PortBus must stay trivially copyable");
static_assert(sizeof(PortBus) == 1056, "PortBus size must stay aligned to 32 bytes without implicit padding");

} // namespace abd::axmod::dsp
