#include "Modules/Wave30UserSamplerModule.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void UserSamplerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
}

void UserSamplerModule::reset() noexcept
{
    phase_ = 0.0;
    playing_ = false;
    prevStart_ = false;
    prevStop_ = false;
    endPulseSamples_ = 0;
}

void UserSamplerModule::setParam(spec::ParamId, float) noexcept {}

void UserSamplerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].clear();
    outputs[1].clear();
    outputs[2].clear();
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;

    const auto n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const UserSampleData* sample = activeSample_.load(std::memory_order_acquire);
    const std::size_t frameCount = (sample != nullptr) ? sample->left.size() : 0u;
    const double step = (sample != nullptr && sample->sampleRate > 1000.0)
        ? (sample->sampleRate / sampleRate_)
        : 1.0;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float pos01 = inputs != nullptr ? std::clamp(PortBus::sanitizeSample(inputs[0].data[0][i]), 0.0f, 1.0f) : 0.0f;
        const bool startHigh = inputs != nullptr && inputs[1].data[0][i] > 0.5f;
        const bool stopHigh = inputs != nullptr && inputs[2].data[0][i] > 0.5f;

        if (startHigh && !prevStart_ && frameCount > 0)
        {
            phase_ = static_cast<double>(pos01) * static_cast<double>(frameCount - 1);
            playing_ = true;
            endPulseSamples_ = 0;
        }
        if (stopHigh && !prevStop_)
        {
            playing_ = false;
        }
        prevStart_ = startHigh;
        prevStop_ = stopHigh;

        float outL = 0.0f;
        float outR = 0.0f;
        if (playing_ && frameCount > 0)
        {
            const std::size_t idx0 = static_cast<std::size_t>(phase_);
            if (idx0 >= frameCount)
            {
                playing_ = false;
                endPulseSamples_ = 16;
            }
            else
            {
                const std::size_t idx1 = std::min(idx0 + 1, frameCount - 1);
                const float frac = static_cast<float>(phase_ - static_cast<double>(idx0));
                const float l0 = sample->left[idx0];
                const float l1 = sample->left[idx1];
                const float r0 = sample->right.size() == frameCount ? sample->right[idx0] : l0;
                const float r1 = sample->right.size() == frameCount ? sample->right[idx1] : l1;
                outL = PortBus::sanitizeSample(l0 + (l1 - l0) * frac);
                outR = PortBus::sanitizeSample(r0 + (r1 - r0) * frac);
                phase_ += step;
                if (phase_ >= static_cast<double>(frameCount))
                {
                    playing_ = false;
                    endPulseSamples_ = 16;
                }
            }
        }

        outputs[0].data[0][i] = outL;
        outputs[1].data[0][i] = outR;
        if (endPulseSamples_ > 0)
        {
            outputs[2].data[0][i] = 1.0f;
            --endPulseSamples_;
        }
    }
}

} // namespace abd::axmod::dsp
