#include "Modules/Wave12Modules.h"

#include "Core/Polyphony.h"

#include <algorithm>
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

} // namespace

void NoiseGateModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    gate_.prepare(sampleRate);
    gate_.setThresholdNorm(threshold_);
    gate_.setRangeNorm(range_);
    gate_.setAttackNorm(attack_);
    gate_.setReleaseNorm(release_);
    gate_.setHoldNorm(hold_);
    gate_.setPunchNorm(punch_);
    gate_.setMode(mode_);
    gate_.setPower(true);
    reset();
}

void NoiseGateModule::reset() noexcept
{
    gate_.reset();
}

void NoiseGateModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::noise_gate_threshold: threshold_ = v; gate_.setThresholdNorm(v); break;
        case spec::ParamId::noise_gate_range: range_ = v; gate_.setRangeNorm(v); break;
        case spec::ParamId::noise_gate_attack: attack_ = v; gate_.setAttackNorm(v); break;
        case spec::ParamId::noise_gate_release: release_ = v; gate_.setReleaseNorm(v); break;
        case spec::ParamId::noise_gate_hold: hold_ = v; gate_.setHoldNorm(v); break;
        case spec::ParamId::noise_gate_punch: punch_ = v; gate_.setPunchNorm(v); break;
        case spec::ParamId::noise_gate_mode: mode_ = static_cast<int>(std::lround(v)); gate_.setMode(mode_); break;
        default: break;
    }
}

void NoiseGateModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    float* outL = outputs[0].data[0];
    float* outR = outputs[1].data[0];
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outL[i] = inL[i];
        outR[i] = inR[i];
    }
    gate_.process(outL, outR, outL, outR, static_cast<int>(n));
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

void CabinetDistModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    left_.prepare(sampleRate);
    right_.prepare(sampleRate);
    reset();
}

void CabinetDistModule::reset() noexcept
{
    left_.reset();
    right_.reset();
}

void CabinetDistModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::cabinet_dist_drive: drive_ = v; break;
        case spec::ParamId::cabinet_dist_mix: mix_ = v; break;
        default: break;
    }
}

void CabinetDistModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    float* outL = outputs[0].data[0];
    float* outR = outputs[1].data[0];
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float wetL = left_.processSample(inL[i], drive_);
        const float wetR = right_.processSample(inR[i], drive_);
        outL[i] = inL[i] + (wetL - inL[i]) * mix_;
        outR[i] = inR[i] + (wetR - inR[i]) * mix_;
    }
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

void DuckingDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    delay_.prepare(sampleRate);
    delay_.setMixNorm(mix_);
    delay_.setTimeNorm(time_);
    delay_.setFeedbackNorm(feedback_);
    delay_.setThresholdNorm(threshold_);
    delay_.setRatioNorm(ratio_);
    reset();
}

void DuckingDelayModule::reset() noexcept
{
    delay_.reset();
}

void DuckingDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::ducking_delay_mix: mix_ = v; delay_.setMixNorm(v); break;
        case spec::ParamId::ducking_delay_time: time_ = v; delay_.setTimeNorm(v); break;
        case spec::ParamId::ducking_delay_feedback: feedback_ = v; delay_.setFeedbackNorm(v); break;
        case spec::ParamId::ducking_delay_threshold: threshold_ = v; delay_.setThresholdNorm(v); break;
        case spec::ParamId::ducking_delay_ratio: ratio_ = v; delay_.setRatioNorm(v); break;
        default: break;
    }
}

void DuckingDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    delay_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

void Env4L4tModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    for (auto& env : env_)
    {
        env.prepare(sampleRate_);
        env.setCalibration(20.0f);
    }
    applyAll();
    reset();
}

void Env4L4tModule::reset() noexcept
{
    for (auto& env : env_) env.reset();
    prevGate_.fill(0.0f);
    prevTrig_.fill(0.0f);
    lastChannels_ = 1;
}

void Env4L4tModule::applyAll() noexcept
{
    for (auto& env : env_)
        env.setParameters(levels_[0], levels_[1], levels_[2], levels_[3],
                          times_[0], times_[1], times_[2], times_[3], repeat_);
}

void Env4L4tModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::env_4l4t_level1: levels_[0] = value; break;
        case spec::ParamId::env_4l4t_level2: levels_[1] = value; break;
        case spec::ParamId::env_4l4t_level3: levels_[2] = value; break;
        case spec::ParamId::env_4l4t_level4: levels_[3] = value; break;
        case spec::ParamId::env_4l4t_time1: times_[0] = v; break;
        case spec::ParamId::env_4l4t_time2: times_[1] = v; break;
        case spec::ParamId::env_4l4t_time3: times_[2] = v; break;
        case spec::ParamId::env_4l4t_time4: times_[3] = v; break;
        case spec::ParamId::env_4l4t_repeat: repeat_ = v >= 0.5f; break;
        default: break;
    }
    applyAll();
}

void Env4L4tModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    if (channels < lastChannels_)
    {
        for (std::uint32_t v = channels; v < lastChannels_; ++v)
        {
            env_[v].reset();
            prevGate_[v] = 0.0f;
            prevTrig_[v] = 0.0f;
        }
    }
    lastChannels_ = channels;

    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        auto& env = env_[channel];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float gate = inputs != nullptr ? PortBus::sanitizeSample(inputs[0].data[channel][i]) : 0.0f;
            const float trig = inputs != nullptr ? PortBus::sanitizeSample(inputs[1].data[channel][i]) : 0.0f;
            const bool gateHigh = gate > 0.5f;
            const bool trigHigh = trig > 0.5f;
            if (trigHigh && prevTrig_[channel] <= 0.5f)
                env.trigger();
            else if (gateHigh && prevGate_[channel] <= 0.5f)
                env.trigger();
            if (!gateHigh && prevGate_[channel] > 0.5f)
                env.release();
            prevGate_[channel] = gate;
            prevTrig_[channel] = trig;
            outputs[0].data[channel][i] = PortBus::sanitizeSample(env.process());
        }
    }
}

void MasterLimiterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    limiter_.prepare(sampleRate);
    limiter_.setCeilingDb(-12.0f + ceiling_ * 12.0f);
    limiter_.setReleaseMs(5.0f + release_ * 495.0f);
    limiter_.setEnabled(enabled_);
    reset();
}

void MasterLimiterModule::reset() noexcept
{
    limiter_.reset();
}

void MasterLimiterModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::master_limiter_ceiling:
            ceiling_ = v;
            limiter_.setCeilingDb(-12.0f + v * 12.0f);
            break;
        case spec::ParamId::master_limiter_release:
            release_ = v;
            limiter_.setReleaseMs(5.0f + v * 495.0f);
            break;
        case spec::ParamId::master_limiter_enabled:
            enabled_ = v >= 0.5f;
            limiter_.setEnabled(enabled_);
            break;
        default: break;
    }
}

void MasterLimiterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    float* outL = outputs[0].data[0];
    float* outR = outputs[1].data[0];
    const float* inL = channelPtr(inputs, 0, 0, silence);
    const float* inR = channelPtr(inputs, 1, 0, silence);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outL[i] = inL[i];
        outR[i] = inR[i];
    }
    limiter_.process(outL, outR, static_cast<int>(n));
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

} // namespace abd::axmod::dsp
