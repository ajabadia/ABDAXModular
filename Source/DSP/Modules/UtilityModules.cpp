#include "Modules/UtilityModules.h"
#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void Mux4Module::prepare(double, std::uint32_t) noexcept
{
}

void Mux4Module::reset() noexcept
{
}

void Mux4Module::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::mux_4_select)
        select_ = std::clamp(std::round(value), 0.0f, 3.0f);
}

void Mux4Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 5);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            const float cv = inputs ? std::clamp(readVoiceSample(inputs[4], channel, i), 0.0f, 1.0f) : 0.0f;
            const int selected = std::clamp(static_cast<int>(std::lround(select_ + cv * 3.0f)), 0, 3);
            const float value = inputs ? readVoiceSample(inputs[selected], channel, i) : 0.0f;
            outputs[0].data[channel][i] = PortBus::sanitizeSample(value);
        }
    }
}

void SignalConvModule::prepare(double, std::uint32_t) noexcept
{
}

void SignalConvModule::reset() noexcept
{
}

void SignalConvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::signal_conv_mode)
        mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2);
}

void SignalConvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            const float in = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            float out = 0.0f;
            if (mode_ == 0)
            {
                out = std::clamp(in * 0.5f + 0.5f, 0.0f, 1.0f);
            }
            else if (mode_ == 1)
            {
                out = (std::clamp(in, 0.0f, 1.0f) - 0.5f) * 2.0f;
            }
            else
            {
                const float vOct = std::clamp(in, -4.0f, 4.0f);
                const float hz = 261.6255653f * std::exp2(vOct);
                out = std::clamp(hz / 20000.0f, 0.0f, 1.0f);
            }
            outputs[0].data[channel][i] = PortBus::sanitizeSample(out);
        }
    }
}

} // namespace abd::axmod::dsp
