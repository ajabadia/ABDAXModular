#include "Modules/Wave7Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

constexpr float kPi = 3.14159265358979323846f;
constexpr float kTwoPi = 6.28318530717958647692f;

} // namespace

void PanCvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::pan_cv_pan) pan_ = std::clamp(value, 0.0f, 1.0f);
}

void PanCvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float cv = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float position = std::clamp(pan_ + cv * 0.5f, 0.0f, 1.0f);
        const float angle = position * (kPi * 0.5f);
        outputs[0].data[0][i] = PortBus::sanitizeSample(in * std::cos(angle));
        outputs[1].data[0][i] = PortBus::sanitizeSample(in * std::sin(angle));
    }
}

void RandCvModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 0.0) ? sampleRate : 48000.0;
    updateSlew();
    reset();
}

void RandCvModule::reset() noexcept
{
    rngState_ = kSeed;
    target_ = 0.0f;
    value_ = 0.0f;
    prevClock_ = false;
}

void RandCvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::rand_cv_range) range_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::rand_cv_slew)
    {
        slew_ = std::clamp(value, 0.0f, 1.0f);
        updateSlew();
    }
}

void RandCvModule::updateSlew() noexcept
{
    if (slew_ <= 0.0001f)
    {
        slewCoeff_ = 1.0f;
        return;
    }
    const float tau = 0.002f * std::pow(500.0f, slew_);
    const double exponent = -1.0 / (static_cast<double>(tau) * sampleRate_);
    slewCoeff_ = std::clamp(1.0f - static_cast<float>(std::exp(exponent)), 0.0f, 1.0f);
}

void RandCvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float clock = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const bool clockHigh = clock > 0.5f;
        if (clockHigh && !prevClock_)
        {
            rngState_ ^= rngState_ << 13;
            rngState_ ^= rngState_ >> 17;
            rngState_ ^= rngState_ << 5;
            const float unit = static_cast<float>(rngState_ >> 8) * (1.0f / 8388608.0f);
            target_ = (unit - 1.0f) * range_;
        }
        prevClock_ = clockHigh;
        value_ += slewCoeff_ * (target_ - value_);
        outputs[0].data[0][i] = value_;
    }
}

void StompDriveModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 0.0) ? sampleRate : 48000.0;
    updateTone();
    reset();
}

void StompDriveModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::stomp_drive_drive) drive_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::stomp_drive_level) level_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::stomp_drive_tone)
    {
        tone_ = std::clamp(value, 0.0f, 1.0f);
        updateTone();
    }
}

void StompDriveModule::updateTone() noexcept
{
    const float cutoff = 250.0f * std::pow(48.0f, tone_);
    const float exponent = -kTwoPi * cutoff / static_cast<float>(sampleRate_);
    toneCoeff_ = std::clamp(1.0f - std::exp(exponent), 0.0001f, 1.0f);
}

void StompDriveModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float gain = 1.0f + drive_ * drive_ * 39.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float shaped = std::tanh(in * gain);
        lowpass_ += toneCoeff_ * (shaped - lowpass_);
        outputs[0].data[0][i] = PortBus::sanitizeSample(lowpass_ * level_);
    }
}

void EdrumKickModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 0.0) ? sampleRate : 48000.0;
    updateCoeffs();
    reset();
}

void EdrumKickModule::reset() noexcept
{
    phase_ = 0.0f;
    ampEnv_ = 0.0f;
    pitchEnv_ = 0.0f;
    prevTrigger_ = false;
}

void EdrumKickModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::edrum_kick_tune) tune_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::edrum_kick_decay) decay_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::edrum_kick_punch) punch_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::edrum_kick_drive) drive_ = std::clamp(value, 0.0f, 1.0f);
    updateCoeffs();
}

void EdrumKickModule::updateCoeffs() noexcept
{
    const float decaySeconds = 0.06f * std::pow(25.0f, decay_);
    ampCoeff_ = static_cast<float>(std::exp(-1.0 / (static_cast<double>(decaySeconds) * sampleRate_)));
    const float pitchSeconds = 0.02f + 0.06f * punch_;
    pitchCoeff_ = static_cast<float>(std::exp(-1.0 / (static_cast<double>(pitchSeconds) * sampleRate_)));
}

void EdrumKickModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float tuneHz = 32.0f * std::pow(3.75f, tune_);
    const float pitchDepth = 1.5f + 3.5f * punch_;
    const float driveGain = 1.0f + drive_ * 8.0f;
    const float maxHz = 0.45f * static_cast<float>(sampleRate_);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float trigger = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float pitchCv = inputs ? std::clamp(PortBus::sanitizeSample(inputs[1].data[0][i]), -4.0f, 4.0f) : 0.0f;
        const bool triggerHigh = trigger > 0.5f;
        if (triggerHigh && !prevTrigger_)
        {
            phase_ = 0.0f;
            ampEnv_ = 1.0f;
            pitchEnv_ = 1.0f;
        }
        prevTrigger_ = triggerHigh;

        const float hz = std::clamp(tuneHz * std::exp2(pitchEnv_ * pitchDepth + pitchCv), 10.0f, maxHz);
        const float body = std::sin(phase_) * ampEnv_;
        outputs[0].data[0][i] = PortBus::sanitizeSample(std::tanh(body * driveGain) * 0.9f);

        phase_ += kTwoPi * hz / static_cast<float>(sampleRate_);
        if (phase_ >= kTwoPi) phase_ -= kTwoPi;
        ampEnv_ *= ampCoeff_;
        if (ampEnv_ < 1.0e-5f) ampEnv_ = 0.0f;
        pitchEnv_ *= pitchCoeff_;
        if (pitchEnv_ < 1.0e-5f) pitchEnv_ = 0.0f;
    }
}

void MacroOscModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::macro_osc_sub: sub_ = v; break;
        case spec::ParamId::macro_osc_fund: fund_ = v; break;
        case spec::ParamId::macro_osc_h2: h2_ = v; break;
        case spec::ParamId::macro_osc_h3: h3_ = v; break;
        case spec::ParamId::macro_osc_h4: h4_ = v; break;
        case spec::ParamId::macro_osc_h5: h5_ = v; break;
        case spec::ParamId::macro_osc_h6: h6_ = v; break;
        case spec::ParamId::macro_osc_h7: h7_ = v; break;
        default: break;
    }
}

void MacroOscModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float sampleRate = (ctx.sampleRate > 0.0) ? static_cast<float>(ctx.sampleRate) : 48000.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float pitchCv = inputs ? std::clamp(PortBus::sanitizeSample(inputs[0].data[0][i]), -6.0f, 6.0f) : 0.0f;
        const float subCv = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float hz = 261.625565f * std::exp2(pitchCv);
        const float increment = std::clamp(hz / sampleRate, 0.0f, 0.45f);
        const float subGain = std::clamp(sub_ + subCv, 0.0f, 1.0f);
        const float w = kTwoPi * phase_;
        const float sum = fund_ * std::sin(w)
                        + h2_ * std::sin(2.0f * w)
                        + h3_ * std::sin(3.0f * w)
                        + h4_ * std::sin(4.0f * w)
                        + h5_ * std::sin(5.0f * w)
                        + h6_ * std::sin(6.0f * w)
                        + h7_ * std::sin(7.0f * w)
                        + subGain * std::sin(0.5f * w);
        outputs[0].data[0][i] = std::clamp(sum * 0.3f, -1.0f, 1.0f);
        phase_ += increment;
        if (phase_ >= 1.0f) phase_ -= 1.0f;
    }
}

} // namespace abd::axmod::dsp
