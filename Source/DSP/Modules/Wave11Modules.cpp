#include "Modules/Wave11Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

constexpr std::size_t kSampleTableSize = 48000;
using SampleTable = std::array<float, kSampleTableSize>;
using SampleTables = std::array<SampleTable, 4>;

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float inputSample(const PortBus* inputs, std::uint16_t port, std::size_t sample) noexcept
{
    return inputs != nullptr ? inputs[port].data[0][sample] : 0.0f;
}

void setStereoActive(PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

float nextNoise(std::uint32_t& seed) noexcept
{
    seed = seed * 1664525u + 1013904223u;
    return static_cast<float>((seed >> 8) & 0x00FFFFFFu) / 8388608.0f - 1.0f;
}

void fillSampleTables(SampleTables& tables) noexcept
{
    constexpr float kTwoPi = 6.28318530717958647692f;
    constexpr float kInvRate = 1.0f / 48000.0f;

    for (std::size_t i = 0; i < kSampleTableSize; ++i)
    {
        const float t = static_cast<float>(i) * kInvRate;
        const float envPerc = std::exp(-t * 7.0f);
        const float envTrans = std::exp(-t * 35.0f);
        const float envString = std::exp(-t * 2.2f);

        const float phaseKick = kTwoPi * (48.0f * t + (120.0f / 22.0f) * (1.0f - std::exp(-t * 22.0f)));
        tables[0][i] = std::sin(phaseKick) * envPerc;

        const float transient = std::sin(kTwoPi * 1800.0f * t) * 0.35f + std::sin(kTwoPi * 4200.0f * t) * 0.15f;
        tables[1][i] = transient * envTrans;

        const float string = std::sin(kTwoPi * 110.0f * t)
            + 0.5f * std::sin(kTwoPi * 220.0f * t + 0.2f)
            + 0.25f * std::sin(kTwoPi * 330.0f * t + 0.4f)
            + 0.12f * std::sin(kTwoPi * 440.0f * t + 0.6f);
        tables[2][i] = string * 0.35f * envString;
    }

    std::uint32_t seed = 0xA53C9E1Du;
    float lowpass = 0.0f;
    const float noiseCoeff = 1.0f - std::exp(-kTwoPi * 3500.0f * kInvRate);
    for (std::size_t i = 0; i < kSampleTableSize; ++i)
    {
        const float t = static_cast<float>(i) * kInvRate;
        const float white = nextNoise(seed);
        lowpass += noiseCoeff * (white - lowpass);
        tables[0][i] += white * 0.08f * std::exp(-t * 55.0f);
        tables[1][i] += white * 0.22f * std::exp(-t * 70.0f);
        tables[2][i] += white * 0.06f * std::exp(-t * 90.0f);
        tables[3][i] = lowpass * std::exp(-t * 2.5f);
    }

    for (auto& table : tables)
    {
        float peak = 0.0f;
        for (const float sample : table) peak = std::max(peak, std::abs(sample));
        if (peak <= 0.0f) continue;
        const float gain = 0.9f / peak;
        for (float& sample : table) sample *= gain;
    }
}

const SampleTables& sampleTables() noexcept
{
    static SampleTables tables{};
    static const bool initialized = [] { fillSampleTables(tables); return true; }();
    (void) initialized;
    return tables;
}

} // namespace

void SamplePlayerModule::updateEnvelopeCoeff() noexcept
{
    const double seconds = std::max(0.01, static_cast<double>(decay_));
    envelopeCoeff_ = static_cast<float>(std::exp(-1.0 / (seconds * sampleRate_)));
}

void SamplePlayerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    (void) sampleTables();
    updateEnvelopeCoeff();
    reset();
}

void SamplePlayerModule::reset() noexcept
{
    position_ = 0.0f;
    envelope_ = 0.0f;
    active_ = false;
    prevTrigger_ = false;
}

void SamplePlayerModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::sample_player_bank:
            bank_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
            break;
        case spec::ParamId::sample_player_pitch:
            pitch_ = std::clamp(value, -24.0f, 24.0f);
            break;
        case spec::ParamId::sample_player_start:
            start_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::sample_player_decay:
            decay_ = std::clamp(value, 0.01f, 4.0f);
            updateEnvelopeCoeff();
            break;
        case spec::ParamId::sample_player_reverse:
            reverse_ = value >= 0.5f;
            break;
        default:
            break;
    }
}

void SamplePlayerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;
    const auto& table = sampleTables()[static_cast<std::size_t>(bank_)];
    const float tableMax = static_cast<float>(kSampleTableSize - 1);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float trigger = inputSample(inputs, 0, i);
        const float startCv = std::clamp(inputSample(inputs, 2, i), -1.0f, 1.0f);
        const bool triggerHigh = trigger > 0.5f;
        if (triggerHigh && !prevTrigger_)
        {
            const float begin = std::clamp(start_ + startCv, 0.0f, 1.0f);
            position_ = reverse_ ? (1.0f - begin) * tableMax : begin * tableMax;
            envelope_ = 1.0f;
            active_ = true;
        }
        prevTrigger_ = triggerHigh;

        float sample = 0.0f;
        if (active_ && position_ >= 0.0f && position_ <= tableMax)
        {
            const auto index = static_cast<std::size_t>(std::clamp(position_, 0.0f, tableMax));
            sample = table[index] * envelope_;

            const float pitchCv = std::clamp(inputSample(inputs, 1, i), -4.0f, 4.0f);
            const float semitones = std::clamp(pitch_ + pitchCv * 12.0f, -48.0f, 48.0f);
            const float rate = static_cast<float>(sampleRate_ / 48000.0) * std::exp2(semitones / 12.0f);
            position_ += reverse_ ? -rate : rate;
            envelope_ *= envelopeCoeff_;
            if (envelope_ < 1.0e-4f || position_ < 0.0f || position_ > tableMax) active_ = false;
        }
        outputs[0].data[0][i] = PortBus::sanitizeSample(sample);
    }
}

void TapeDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    delay_.prepare(sampleRate);
    delay_.setMixNorm(mix_);
    delay_.setTimeNorm(time_);
    delay_.setFeedbackNorm(feedback_);
    delay_.setWobbleNorm(wobble_);
    delay_.setSaturationNorm(saturation_);
    delay_.setToneNorm(tone_);
}

void TapeDelayModule::reset() noexcept { delay_.reset(); }

void TapeDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::tape_delay_mix: mix_ = v; delay_.setMixNorm(v); break;
        case spec::ParamId::tape_delay_time: time_ = v; delay_.setTimeNorm(v); break;
        case spec::ParamId::tape_delay_feedback: feedback_ = v; delay_.setFeedbackNorm(v); break;
        case spec::ParamId::tape_delay_wobble: wobble_ = v; delay_.setWobbleNorm(v); break;
        case spec::ParamId::tape_delay_saturation: saturation_ = v; delay_.setSaturationNorm(v); break;
        case spec::ParamId::tape_delay_tone: tone_ = v; delay_.setToneNorm(v); break;
        default: break;
    }
}

void TapeDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    delay_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void FlangerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    flanger_.prepare(sampleRate);
    flanger_.setRateNorm(rate_);
    flanger_.setDepthLNorm(depthL_);
    flanger_.setDepthRNorm(depthR_);
    flanger_.setBaseDelayLNorm(baseDelay_);
    flanger_.setBaseDelayRNorm(baseDelay_);
    flanger_.setPhaseNorm(phase_);
    flanger_.setFeedbackNorm(feedback_);
}

void FlangerModule::reset() noexcept { flanger_.reset(); }

void FlangerModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::flanger_rate: rate_ = v; flanger_.setRateNorm(v); break;
        case spec::ParamId::flanger_depth_l: depthL_ = v; flanger_.setDepthLNorm(v); break;
        case spec::ParamId::flanger_depth_r: depthR_ = v; flanger_.setDepthRNorm(v); break;
        case spec::ParamId::flanger_base_delay:
            baseDelay_ = v;
            flanger_.setBaseDelayLNorm(v);
            flanger_.setBaseDelayRNorm(v);
            break;
        case spec::ParamId::flanger_phase: phase_ = v; flanger_.setPhaseNorm(v); break;
        case spec::ParamId::flanger_feedback: feedback_ = v; flanger_.setFeedbackNorm(v); break;
        default: break;
    }
}

void FlangerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    flanger_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void RotarySpeakerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    rotary_.prepare(sampleRate);
    rotary_.setLoSpeedNorm(loSpeed_);
    rotary_.setHiSpeedNorm(hiSpeed_);
    rotary_.setAccelNorm(accel_);
    rotary_.setDistanceNorm(distance_);
    rotary_.setBalanceNorm(balance_);
    rotary_.setMotorRunning(true);
    rotary_.setSpeedFast(fast_);
}

void RotarySpeakerModule::reset() noexcept { rotary_.reset(); }

void RotarySpeakerModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::rotary_speaker_lo_speed: loSpeed_ = v; rotary_.setLoSpeedNorm(v); break;
        case spec::ParamId::rotary_speaker_hi_speed: hiSpeed_ = v; rotary_.setHiSpeedNorm(v); break;
        case spec::ParamId::rotary_speaker_accel: accel_ = v; rotary_.setAccelNorm(v); break;
        case spec::ParamId::rotary_speaker_distance: distance_ = v; rotary_.setDistanceNorm(v); break;
        case spec::ParamId::rotary_speaker_balance: balance_ = v; rotary_.setBalanceNorm(v); break;
        case spec::ParamId::rotary_speaker_fast: fast_ = v >= 0.5f; rotary_.setSpeedFast(fast_); break;
        default: break;
    }
}

void RotarySpeakerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    rotary_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void AutoPanModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    panner_.prepare(sampleRate);
    panner_.setSpeedNorm(speed_);
    panner_.setWaveNorm(wave_);
    panner_.setDepthNorm(depth_);
    panner_.setEnvSpdNorm(envSpeed_);
    panner_.setEnvDepthNorm(envDepth_);
    panner_.setAttackNorm(attack_);
    panner_.setReleaseNorm(release_);
    panner_.setHoldNorm(hold_);
}

void AutoPanModule::reset() noexcept { panner_.reset(); }

void AutoPanModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::auto_pan_speed: speed_ = v; panner_.setSpeedNorm(v); break;
        case spec::ParamId::auto_pan_wave: wave_ = v; panner_.setWaveNorm(v); break;
        case spec::ParamId::auto_pan_depth: depth_ = v; panner_.setDepthNorm(v); break;
        case spec::ParamId::auto_pan_env_spd: envSpeed_ = v; panner_.setEnvSpdNorm(v); break;
        case spec::ParamId::auto_pan_env_depth: envDepth_ = v; panner_.setEnvDepthNorm(v); break;
        case spec::ParamId::auto_pan_attack: attack_ = v; panner_.setAttackNorm(v); break;
        case spec::ParamId::auto_pan_release: release_ = v; panner_.setReleaseNorm(v); break;
        case spec::ParamId::auto_pan_hold: hold_ = v; panner_.setHoldNorm(v); break;
        default: break;
    }
}

void AutoPanModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    panner_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

} // namespace abd::axmod::dsp
