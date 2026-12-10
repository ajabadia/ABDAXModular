#include "Modules/Wave37PdDspModules.h"
#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp
{
namespace
{

constexpr std::array<float, 4> kHilbertA{
    0.6923878f, 0.9360654322959f, 0.9882295226860f, 0.9987488452737f
};
constexpr std::array<float, 4> kHilbertB{
    0.4021921162426f, 0.8561710882420f, 0.9722909545651f, 0.9952884791278f
};

template <typename Stage>
float stepAllpass(Stage& s, float coef, float x) noexcept
{
    const float y = coef * (x + s.y2) - s.x2;
    s.x2 = s.x1; s.x1 = x;
    s.y2 = s.y1; s.y1 = y;
    return y;
}

float readDelayFrac(const float* buf, std::uint32_t size, std::uint32_t writePos, float delaySamples) noexcept
{
    const float clamped = std::clamp(delaySamples, 1.0f, static_cast<float>(size - 2));
    const std::uint32_t d0 = static_cast<std::uint32_t>(clamped);
    const float frac = clamped - static_cast<float>(d0);
    const std::uint32_t idx0 = (writePos + size - d0) % size;
    const std::uint32_t idx1 = (idx0 + size - 1) % size;
    return buf[idx0] + frac * (buf[idx1] - buf[idx0]);
}

} // namespace

void HilbertModule::prepare(double, std::uint32_t) noexcept { reset(); }
void HilbertModule::reset() noexcept { branchA_.fill({}); branchB_.fill({}); delayA_ = 0.0f; }
void HilbertModule::setParam(spec::ParamId, float) noexcept {}
void HilbertModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float x = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        float a = x;
        float b = x;
        for (std::size_t k = 0; k < 4; ++k)
        {
            a = stepAllpass(branchA_[k], kHilbertA[k], a);
            b = stepAllpass(branchB_[k], kHilbertB[k], b);
        }
        outputs[0].data[0][i] = PortBus::sanitizeSample(delayA_);
        outputs[1].data[0][i] = PortBus::sanitizeSample(b);
        delayA_ = a;
    }
}

void ComplexModModule::prepare(double, std::uint32_t) noexcept {}
void ComplexModModule::reset() noexcept {}
void ComplexModModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::complex_mod_gain) gain_ = std::clamp(value, 0.0f, 2.0f);
}
void ComplexModModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float aRe = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float aIm = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float bRe = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
        const float bIm = inputs ? PortBus::sanitizeSample(inputs[3].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = PortBus::sanitizeSample((aRe * bRe - aIm * bIm) * gain_);
        outputs[1].data[0][i] = PortBus::sanitizeSample((aRe * bIm + aIm * bRe) * gain_);
    }
}

void BonkModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}
void BonkModule::reset() noexcept
{
    fastEnv_ = 0.0f; slowEnv_ = 0.0f; vel_ = 0.0f;
    pulseRem_ = 0; refractRem_ = 0;
}
void BonkModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::bonk_thresh) thresh_ = std::clamp(value, 0.05f, 1.0f);
    else if (param == spec::ParamId::bonk_min_time) minTimeMs_ = std::clamp(value, 10.0f, 500.0f);
    else if (param == spec::ParamId::bonk_mask) mask_ = std::clamp(value, 0.0f, 1.0f);
}
void BonkModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    const float fastDecay = std::exp(-1.0f / static_cast<float>(0.015 * sampleRate_));
    const float slowDecay = std::exp(-1.0f / static_cast<float>((0.04 + 0.16 * mask_) * sampleRate_));
    const std::uint32_t pulseLen = std::max<std::uint32_t>(1, static_cast<std::uint32_t>(0.002 * sampleRate_));
    const std::uint32_t refractLen = std::max<std::uint32_t>(1, static_cast<std::uint32_t>(0.001 * minTimeMs_ * sampleRate_));
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float absIn = std::abs(inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f);
        fastEnv_ = absIn > fastEnv_ ? absIn : fastEnv_ * fastDecay;
        slowEnv_ = absIn > slowEnv_ ? slowEnv_ + 0.05f * (absIn - slowEnv_) : slowEnv_ * slowDecay;
        if (refractRem_ > 0) --refractRem_;
        else if (fastEnv_ > thresh_ && fastEnv_ > slowEnv_ * (1.0f + mask_ * 1.5f))
        {
            pulseRem_ = pulseLen;
            refractRem_ = refractLen;
            vel_ = std::clamp(fastEnv_, 0.0f, 1.0f);
        }
        outputs[0].data[0][i] = pulseRem_ > 0 ? (--pulseRem_, 1.0f) : 0.0f;
        outputs[1].data[0][i] = vel_;
        outputs[2].data[0][i] = PortBus::sanitizeSample(fastEnv_);
    }
}

void MultiTapDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}
void MultiTapDelayModule::reset() noexcept { writePos_ = 0; buffer_.fill(0.0f); }
void MultiTapDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::multi_tap_delay_time_1) times_[0] = std::clamp(value, 0.005f, 2.0f);
    else if (param == spec::ParamId::multi_tap_delay_time_2) times_[1] = std::clamp(value, 0.005f, 2.0f);
    else if (param == spec::ParamId::multi_tap_delay_time_3) times_[2] = std::clamp(value, 0.005f, 2.0f);
    else if (param == spec::ParamId::multi_tap_delay_time_4) times_[3] = std::clamp(value, 0.005f, 2.0f);
    else if (param == spec::ParamId::multi_tap_delay_feedback) feedback_ = std::clamp(value, 0.0f, 0.95f);
    else if (param == spec::ParamId::multi_tap_delay_mix) mix_ = std::clamp(value, 0.0f, 1.0f);
}
void MultiTapDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 5; ++p) outputs[p].activeChannels = 1;
    const float sr = static_cast<float>(sampleRate_);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float dry = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float fbCv = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) * 0.5f : 0.0f;
        const float fb = std::clamp(feedback_ + fbCv, 0.0f, 0.95f);
        float wetSum = 0.0f;
        for (int t = 0; t < 4; ++t)
        {
            const float tap = readDelayFrac(buffer_.data(), kMaxSamples, writePos_, times_[t] * sr);
            outputs[t].data[0][i] = PortBus::sanitizeSample(tap);
            wetSum += tap * 0.5f;
        }
        buffer_[writePos_] = PortBus::sanitizeSample(dry + outputs[0].data[0][i] * fb);
        writePos_ = (writePos_ + 1) % kMaxSamples;
        outputs[4].data[0][i] = PortBus::sanitizeSample(dry + mix_ * (wetSum - dry));
    }
}

} // namespace abd::axmod::dsp
