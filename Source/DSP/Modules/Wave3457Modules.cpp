#include "Modules/Wave3457Modules.h"

#include <algorithm>

namespace abd::axmod::dsp {

void PassThruDspModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[0].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
    }
}

} // namespace abd::axmod::dsp
