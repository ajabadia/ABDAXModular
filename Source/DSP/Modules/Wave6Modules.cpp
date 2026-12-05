#include "Modules/Wave6Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void MathOpsModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::math_ops_div_floor) divFloor_ = std::clamp(value, 0.001f, 1.0f);
    else if (param == spec::ParamId::math_ops_invert_b) invertB_ = (value >= 0.5f);
}

void MathOpsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 6; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        if (invertB_) b = -b;
        const float safeB = (std::fabs(b) < divFloor_) ? (b < 0.0f ? -divFloor_ : divFloor_) : b;
        outputs[0].data[0][i] = std::clamp(a * b, -1.0f, 1.0f);
        outputs[1].data[0][i] = std::clamp(a / safeB, -1.0f, 1.0f);
        outputs[2].data[0][i] = std::clamp(a + b, -1.0f, 1.0f);
        outputs[3].data[0][i] = std::clamp(a - b, -1.0f, 1.0f);
        outputs[4].data[0][i] = -a;
        outputs[5].data[0][i] = -b;
    }
}

void ComparatorLogicModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::comparator_logic_threshold) threshold_ = std::clamp(value, -1.0f, 1.0f);
    else if (param == spec::ParamId::comparator_logic_flipflop_mode) flipFlopMode_ = (value >= 0.5f);
}

void ComparatorLogicModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 4; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[2].data[0][i]) > 0.5f);
        const bool cmp = (a > (b + threshold_));
        const bool aHigh = (a > 0.5f);
        const bool bHigh = (b > 0.5f);
        if (rst && !prevRst_) flipFlopQ_ = false;
        else if (cmp && !prevCmp_) flipFlopQ_ = flipFlopMode_ ? !flipFlopQ_ : true;
        prevCmp_ = cmp;
        prevRst_ = rst;
        outputs[0].data[0][i] = cmp ? 1.0f : 0.0f;
        outputs[1].data[0][i] = (aHigh && bHigh) ? 1.0f : 0.0f;
        outputs[2].data[0][i] = (aHigh != bHigh) ? 1.0f : 0.0f;
        outputs[3].data[0][i] = flipFlopQ_ ? 1.0f : 0.0f;
    }
}

void ClockDividerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::clock_divider_div) maxDiv_ = std::clamp(static_cast<int>(std::lround(value)), 1, 16);
}

void ClockDividerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 3; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clk = inputs && (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f);
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[1].data[0][i]) > 0.5f);
        if (rst && !prevRst_) count_ = 0;
        else if (clk && !prevClk_) count_ = (count_ + 1u) % static_cast<std::uint32_t>(maxDiv_ * 8);
        prevClk_ = clk;
        prevRst_ = rst;
        outputs[0].data[0][i] = ((count_ & 1u) == 0u && clk) ? 1.0f : 0.0f;
        outputs[1].data[0][i] = ((count_ & 3u) == 0u && clk) ? 1.0f : 0.0f;
        outputs[2].data[0][i] = ((count_ & 7u) == 0u && clk) ? 1.0f : 0.0f;
    }
}

void StepSeq16Module::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::step_seq_16_step1: steps_[0] = v; break;
        case spec::ParamId::step_seq_16_step2: steps_[1] = v; break;
        case spec::ParamId::step_seq_16_step3: steps_[2] = v; break;
        case spec::ParamId::step_seq_16_step4: steps_[3] = v; break;
        case spec::ParamId::step_seq_16_step5: steps_[4] = v; break;
        case spec::ParamId::step_seq_16_step6: steps_[5] = v; break;
        case spec::ParamId::step_seq_16_step7: steps_[6] = v; break;
        case spec::ParamId::step_seq_16_step8: steps_[7] = v; break;
        case spec::ParamId::step_seq_16_step9: steps_[8] = v; break;
        case spec::ParamId::step_seq_16_step10: steps_[9] = v; break;
        case spec::ParamId::step_seq_16_step11: steps_[10] = v; break;
        case spec::ParamId::step_seq_16_step12: steps_[11] = v; break;
        case spec::ParamId::step_seq_16_step13: steps_[12] = v; break;
        case spec::ParamId::step_seq_16_step14: steps_[13] = v; break;
        case spec::ParamId::step_seq_16_step15: steps_[14] = v; break;
        case spec::ParamId::step_seq_16_step16: steps_[15] = v; break;
        default: break;
    }
}

void StepSeq16Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clk = inputs && (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f);
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[1].data[0][i]) > 0.5f);
        if (rst && !prevRst_) stepIndex_ = 0;
        else if (clk && !prevClk_) stepIndex_ = (stepIndex_ + 1u) & 15u;
        prevClk_ = clk;
        prevRst_ = rst;
        outputs[0].data[0][i] = steps_[stepIndex_];
        outputs[1].data[0][i] = clk ? 1.0f : 0.0f;
    }
}

void CrossfaderModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::crossfader_amount) amount_ = std::clamp(value, 0.0f, 1.0f);
}

void CrossfaderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float cv = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
        const float mix = std::clamp(amount_ + cv, 0.0f, 1.0f);
        outputs[0].data[0][i] = a * (1.0f - mix) + b * mix;
    }
}

void RectifierModule::setParam(spec::ParamId param, float value) noexcept
{
    // 0 = Half-wave, 1 = Full-wave, 2 = Pass through (bypass), igual que el Diode del G1.
    if (param == spec::ParamId::rectifier_mode) mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2);
}

void RectifierModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        if (mode_ == 2) outputs[0].data[0][i] = in;
        else outputs[0].data[0][i] = (mode_ == 1) ? std::fabs(in) : (in > 0.0f ? in : 0.0f);
    }
}

} // namespace abd::axmod::dsp
