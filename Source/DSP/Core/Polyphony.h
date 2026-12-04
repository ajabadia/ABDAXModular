#pragma once

#include "Core/PortBus.h"

#include <algorithm>
#include <cstdint>

namespace abd::axmod::dsp {

// Voice count for a module: the largest channel count among its connected
// inputs. Mono inputs are broadcast to every voice; poly inputs keep their
// per-voice channel.
inline std::uint32_t polyVoiceCount(const PortBus* inputs, std::uint16_t numInputs) noexcept
{
    std::uint32_t channels = 1;
    if (inputs != nullptr)
    {
        for (std::uint16_t p = 0; p < numInputs; ++p)
            channels = std::max(channels, inputs[p].activeChannels);
    }
    return std::clamp<std::uint32_t>(channels, 1, static_cast<std::uint32_t>(kMaxPolyVoices));
}

inline float readVoiceSample(const PortBus& bus, std::uint32_t channel, std::uint32_t sample) noexcept
{
    const std::uint32_t source = channel < bus.activeChannels ? channel : 0;
    return PortBus::sanitizeSample(bus.data[source][sample]);
}

inline void setOutputChannels(PortBus* outputs, std::uint16_t numOutputs, std::uint32_t channels) noexcept
{
    if (outputs == nullptr) return;
    for (std::uint16_t p = 0; p < numOutputs; ++p)
        outputs[p].activeChannels = channels;
}

} // namespace abd::axmod::dsp
