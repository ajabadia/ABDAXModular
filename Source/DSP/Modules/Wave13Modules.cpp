#include "Modules/Wave13Modules.h"

#include <algorithm>
#include <array>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

const float* channelPtr(const PortBus* inputs, std::uint16_t port, std::uint32_t channel,
                        std::array<float, kSubBlockSize>& silence) noexcept
{
    if (inputs == nullptr) return silence.data();
    return inputs[port].data[channel];
}

void setStereoActive(PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

} // namespace

void DecimDelayModule::applyAll() noexcept
{
    delay_.setMixNorm(mix_);
    delay_.setTimeNorm(time_);
    delay_.setDownSampleNorm(downsample_);
    delay_.setBitReduceNorm(bitReduce_);
    delay_.setCutoffNorm(cutoff_);
    delay_.setResonanceNorm(resonance_);
    delay_.setFeedLNorm(feedL_);
    delay_.setFeedRNorm(feedR_);
    delay_.setFilterType(filterType_);
    delay_.setFactorLNorm(static_cast<float>(factorL_) / 8.0f);
    delay_.setFactorRNorm(static_cast<float>(factorR_) / 8.0f);
    delay_.setDecimatePre(decimatePre_);
}

void DecimDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    delay_.prepare(sampleRate);
    applyAll();
    reset();
}

void DecimDelayModule::reset() noexcept
{
    delay_.reset();
}

void DecimDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::decim_delay_mix: mix_ = v; delay_.setMixNorm(v); break;
        case spec::ParamId::decim_delay_time: time_ = v; delay_.setTimeNorm(v); break;
        case spec::ParamId::decim_delay_downsample: downsample_ = v; delay_.setDownSampleNorm(v); break;
        case spec::ParamId::decim_delay_bit_reduce: bitReduce_ = v; delay_.setBitReduceNorm(v); break;
        case spec::ParamId::decim_delay_cutoff: cutoff_ = v; delay_.setCutoffNorm(v); break;
        case spec::ParamId::decim_delay_resonance: resonance_ = v; delay_.setResonanceNorm(v); break;
        case spec::ParamId::decim_delay_feed_l: feedL_ = v; delay_.setFeedLNorm(v); break;
        case spec::ParamId::decim_delay_feed_r: feedR_ = v; delay_.setFeedRNorm(v); break;
        case spec::ParamId::decim_delay_filter_type:
            filterType_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
            delay_.setFilterType(filterType_);
            break;
        case spec::ParamId::decim_delay_factor_l:
            factorL_ = std::clamp(static_cast<int>(std::lround(value)), 0, 8);
            delay_.setFactorLNorm(static_cast<float>(factorL_) / 8.0f);
            break;
        case spec::ParamId::decim_delay_factor_r:
            factorR_ = std::clamp(static_cast<int>(std::lround(value)), 0, 8);
            delay_.setFactorRNorm(static_cast<float>(factorR_) / 8.0f);
            break;
        case spec::ParamId::decim_delay_decimate_pre: decimatePre_ = v < 0.5f; delay_.setDecimatePre(decimatePre_); break;
        default: break;
    }
}

void DecimDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    delay_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
    setStereoActive(outputs);
}

void EnhancerModule::applyAll() noexcept
{
    enhancer_.setParameter(0, outGain_);
    enhancer_.setParameter(1, spread_);
    enhancer_.setParameter(2, bassGain_);
    enhancer_.setParameter(3, bassFreq_);
    enhancer_.setParameter(4, midGain_);
    enhancer_.setParameter(5, midQ_);
    enhancer_.setParameter(6, hiGain_);
    enhancer_.setParameter(7, hiFreq_);
    enhancer_.setParameter(8, solo_ ? 1.0f : 0.0f);
}

void EnhancerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    enhancer_.prepare(sampleRate);
    applyAll();
    reset();
}

void EnhancerModule::reset() noexcept
{
    enhancer_.reset();
}

void EnhancerModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::enhancer_out_gain: outGain_ = v; enhancer_.setParameter(0, v); break;
        case spec::ParamId::enhancer_spread: spread_ = v; enhancer_.setParameter(1, v); break;
        case spec::ParamId::enhancer_bass_gain: bassGain_ = v; enhancer_.setParameter(2, v); break;
        case spec::ParamId::enhancer_bass_freq: bassFreq_ = v; enhancer_.setParameter(3, v); break;
        case spec::ParamId::enhancer_mid_gain: midGain_ = v; enhancer_.setParameter(4, v); break;
        case spec::ParamId::enhancer_mid_q: midQ_ = v; enhancer_.setParameter(5, v); break;
        case spec::ParamId::enhancer_hi_gain: hiGain_ = v; enhancer_.setParameter(6, v); break;
        case spec::ParamId::enhancer_hi_freq: hiFreq_ = v; enhancer_.setParameter(7, v); break;
        case spec::ParamId::enhancer_solo: solo_ = v >= 0.5f; enhancer_.setParameter(8, solo_ ? 1.0f : 0.0f); break;
        default: break;
    }
}

void EnhancerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    enhancer_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
    setStereoActive(outputs);
}

void CombulatorModule::applyAll() noexcept
{
    comb_.setParameter(0, mix_);
    comb_.setParameter(1, delayL_);
    comb_.setParameter(2, delayR_);
    comb_.setParameter(3, feedback_);
    comb_.setParameter(4, damping_);
}

void CombulatorModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    comb_.prepare(sampleRate);
    applyAll();
    reset();
}

void CombulatorModule::reset() noexcept
{
    comb_.reset();
}

void CombulatorModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::combulator_mix: mix_ = v; comb_.setParameter(0, v); break;
        case spec::ParamId::combulator_delay_l: delayL_ = v; comb_.setParameter(1, v); break;
        case spec::ParamId::combulator_delay_r: delayR_ = v; comb_.setParameter(2, v); break;
        case spec::ParamId::combulator_feedback: feedback_ = v; comb_.setParameter(3, v); break;
        case spec::ParamId::combulator_damping: damping_ = v; comb_.setParameter(4, v); break;
        default: break;
    }
}

void CombulatorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    comb_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
    setStereoActive(outputs);
}

} // namespace abd::axmod::dsp
