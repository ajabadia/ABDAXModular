#include "Modules/Wave29PolyModules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
std::uint32_t clampSamples(std::uint32_t n) noexcept
{
    return std::min<std::uint32_t>(n, static_cast<std::uint32_t>(kSubBlockSize));
}
} // namespace

void PolyMergeModule::prepare(double, std::uint32_t) noexcept {}
void PolyMergeModule::reset() noexcept {}

void PolyMergeModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::poly_merge_channels && std::isfinite(value))
    {
        channels_ = static_cast<std::uint32_t>(std::clamp(static_cast<int>(std::lround(value)), 1, static_cast<int>(kMaxPolyVoices)));
    }
}

void PolyMergeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].clear();
    outputs[0].activeChannels = channels_;
    if (inputs == nullptr) return;
    const auto n = clampSamples(ctx.numSamples);
    for (std::uint32_t ch = 0; ch < channels_; ++ch)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[0].data[ch][i] = PortBus::sanitizeSample(inputs[ch].data[0][i]);
        }
    }
}

void PolySplitModule::prepare(double, std::uint32_t) noexcept {}
void PolySplitModule::reset() noexcept {}
void PolySplitModule::setParam(spec::ParamId, float) noexcept {}

void PolySplitModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = clampSamples(ctx.numSamples);
    const std::uint32_t active = inputs != nullptr
        ? std::clamp<std::uint32_t>(inputs[0].activeChannels, 1u, static_cast<std::uint32_t>(kMaxPolyVoices))
        : 1u;

    for (std::uint32_t ch = 0; ch < static_cast<std::uint32_t>(kMaxPolyVoices); ++ch)
    {
        outputs[ch].clear();
        outputs[ch].activeChannels = 1;
        if (inputs == nullptr || ch >= active) continue;
        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[ch].data[0][i] = PortBus::sanitizeSample(inputs[0].data[ch][i]);
        }
    }
}

void PolySumModule::prepare(double, std::uint32_t) noexcept {}
void PolySumModule::reset() noexcept {}

void PolySumModule::setParam(spec::ParamId param, float value) noexcept
{
    if (!std::isfinite(value)) return;
    if (param == spec::ParamId::poly_sum_norm)
        normMode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2);
    else if (param == spec::ParamId::poly_sum_level)
        level_ = std::clamp(value, 0.0f, 2.0f);
}

void PolySumModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].clear();
    outputs[0].activeChannels = 1;
    if (inputs == nullptr) return;

    const auto n = clampSamples(ctx.numSamples);
    const std::uint32_t active = std::clamp<std::uint32_t>(inputs[0].activeChannels, 1u, static_cast<std::uint32_t>(kMaxPolyVoices));
    float scale = level_;
    if (normMode_ == 0)
        scale /= static_cast<float>(active);
    else if (normMode_ == 1)
        scale /= std::sqrt(static_cast<float>(active));

    for (std::uint32_t i = 0; i < n; ++i)
    {
        float sum = 0.0f;
        for (std::uint32_t ch = 0; ch < active; ++ch)
        {
            sum += PortBus::sanitizeSample(inputs[0].data[ch][i]);
        }
        outputs[0].data[0][i] = PortBus::sanitizeSample(sum * scale);
    }
}

void PolySpreadModule::prepare(double, std::uint32_t) noexcept {}
void PolySpreadModule::reset() noexcept {}

void PolySpreadModule::setParam(spec::ParamId param, float value) noexcept
{
    if (!std::isfinite(value)) return;
    if (param == spec::ParamId::poly_spread_spread)
        spread_ = std::clamp(value, -1.0f, 1.0f);
    else if (param == spec::ParamId::poly_spread_channels)
        forcedChannels_ = static_cast<std::uint32_t>(std::clamp(static_cast<int>(std::lround(value)), 0, static_cast<int>(kMaxPolyVoices)));
    else if (param == spec::ParamId::poly_spread_mode)
        mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 1);
}

void PolySpreadModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].clear();

    const std::uint32_t inActive = inputs != nullptr
        ? std::clamp<std::uint32_t>(inputs[0].activeChannels, 1u, static_cast<std::uint32_t>(kMaxPolyVoices))
        : 1u;
    const std::uint32_t active = forcedChannels_ > 0 ? forcedChannels_ : inActive;
    outputs[0].activeChannels = active;

    const auto n = clampSamples(ctx.numSamples);
    for (std::uint32_t ch = 0; ch < active; ++ch)
    {
        float normOffset = 0.0f;
        if (active > 1)
        {
            const float ratio = static_cast<float>(ch) / static_cast<float>(active - 1);
            normOffset = (mode_ == 0) ? (2.0f * ratio - 1.0f) : ratio;
        }
        const std::uint32_t srcCh = ch < inActive ? ch : 0u;
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float base = inputs != nullptr ? PortBus::sanitizeSample(inputs[0].data[srcCh][i]) : 0.0f;
            const float cv = inputs != nullptr ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
            outputs[0].data[ch][i] = PortBus::sanitizeSample(base + normOffset * (spread_ + cv));
        }
    }
}

} // namespace abd::axmod::dsp
