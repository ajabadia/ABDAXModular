#include "Modules/Wave10Modules.h"

#include "DspCore/DspFilterFamily.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float inputSample(const PortBus* inputs, std::uint16_t port, std::size_t sample) noexcept
{
    return inputs != nullptr ? inputs[port].data[0][sample] : 0.0f;
}

void setStereoActive(PortBus* outputs, std::uint32_t channels = 1) noexcept
{
    if (outputs == nullptr) return;
    outputs[0].activeChannels = channels;
    outputs[1].activeChannels = channels;
}

} // namespace

void ChorusDModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    chorus_.prepare(sampleRate);
    chorus_.setOn(true);
    chorus_.setMonoMode(false);
    chorus_.setMixNorm(mix_);
    for (int i = 0; i < 4; ++i) chorus_.setPreset(i, i == mode_ - 1);
    chorus_.reset();
}

void ChorusDModule::reset() noexcept
{
    chorus_.reset();
}

void ChorusDModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::chorus_d_mode)
    {
        mode_ = std::clamp(static_cast<int>(std::lround(value)), 1, 4);
        for (int i = 0; i < 4; ++i) chorus_.setPreset(i, i == mode_ - 1);
    }
    else if (param == spec::ParamId::chorus_d_mix)
    {
        mix_ = std::clamp(value, 0.0f, 1.0f);
        chorus_.setMixNorm(mix_);
    }
}

void ChorusDModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    chorus_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void PitchShifterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    shifter_.prepare(sampleRate);
    shifter_.setDelay1Norm(0.0f);
    shifter_.setGain1Norm(1.0f);
    shifter_.setPan1Norm(0.5f);
    shifter_.setDelay2Norm(0.0f);
    shifter_.setGain2Norm(0.0f);
    shifter_.setPan2Norm(0.5f);
    shifter_.setMixNorm(mix_);
    shifter_.setHiCutNorm(1.0f);
    updatePitch(0.0f);
    shifter_.reset();
}

void PitchShifterModule::reset() noexcept
{
    shifter_.reset();
}

void PitchShifterModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::pitch_shifter_semitones:
            semitones_ = std::clamp(value, -12.0f, 12.0f);
            updatePitch(0.0f);
            break;
        case spec::ParamId::pitch_shifter_fine:
            fineCents_ = std::clamp(value, -50.0f, 50.0f);
            shifter_.setCent1Norm((fineCents_ + 50.0f) / 100.0f);
            break;
        case spec::ParamId::pitch_shifter_mix:
            mix_ = std::clamp(value, 0.0f, 1.0f);
            shifter_.setMixNorm(mix_);
            break;
        default:
            break;
    }
}

void PitchShifterModule::updatePitch(float cv) noexcept
{
    const float semis = std::clamp(semitones_ + cv * 12.0f, -12.0f, 12.0f);
    shifter_.setSemi1Norm((semis + 12.0f) / 24.0f);
}

void PitchShifterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    float cv = 0.0f;
    if (inputs != nullptr)
    {
        for (std::uint32_t i = 0; i < n; ++i) cv += inputs[2].data[0][i];
        if (n > 0) cv /= static_cast<float>(n);
    }
    updatePitch(std::clamp(cv, -1.0f, 1.0f));

    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    shifter_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void SpectralDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    delay_.prepare(sampleRate);
    delay_.reset();
}

void SpectralDelayModule::reset() noexcept
{
    delay_.reset();
}

void SpectralDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::spectral_delay_mix: delay_.setParameter(0, v); break;
        case spec::ParamId::spectral_delay_time: delay_.setParameter(1, v); break;
        case spec::ParamId::spectral_delay_bandwidth: delay_.setParameter(2, v); break;
        case spec::ParamId::spectral_delay_feedback: delay_.setParameter(3, v); break;
        case spec::ParamId::spectral_delay_diffusion: delay_.setParameter(4, v); break;
        default: break;
    }
}

void SpectralDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    delay_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void PatternFreezeModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    freeze_.prepare(sampleRate);
    freeze_.setParameter(0, 1.0f);
    freeze_.setParameter(1, length_);
    freeze_.setParameter(2, feedback_);
    freeze_.setParameter(3, regenerate_);
    freeze_.reset();
}

void PatternFreezeModule::reset() noexcept
{
    freeze_.reset();
    wetGain_ = 0.0f;
    frozen_ = false;
    prevTrig_ = false;
}

void PatternFreezeModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::pattern_freeze_length:
            length_ = v;
            freeze_.setParameter(1, v);
            break;
        case spec::ParamId::pattern_freeze_feedback:
            feedback_ = v;
            freeze_.setParameter(2, v);
            break;
        case spec::ParamId::pattern_freeze_regenerate:
            regenerate_ = v;
            freeze_.setParameter(3, v);
            break;
        case spec::ParamId::pattern_freeze_mix:
            mix_ = v;
            break;
        default:
            break;
    }
}

void PatternFreezeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);

    const bool gate = inputSample(inputs, 2, 0) > 0.5f;
    const bool trig = inputSample(inputs, 3, 0) > 0.5f;
    if (trig && !prevTrig_) frozen_ = !frozen_;
    prevTrig_ = trig;

    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    freeze_.process(inL, inR, wetL_.data(), wetR_.data(), static_cast<int>(n));

    const float target = (gate || frozen_) ? mix_ : 0.0f;
    setStereoActive(outputs);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        wetGain_ += (target - wetGain_) * 0.35f;
        outputs[0].data[0][i] = inL[i] * (1.0f - wetGain_) + wetL_[i] * wetGain_;
        outputs[1].data[0][i] = inR[i] * (1.0f - wetGain_) + wetR_[i] * wetGain_;
    }
}

void MidasEqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    eq_.prepare(sampleRate);
    eq_.setEqIn(true);
    eq_.reset();
}

void MidasEqModule::reset() noexcept
{
    eq_.reset();
}

void MidasEqModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::midas_eq_low_gain: eq_.setLoShelfGainNorm(v); break;
        case spec::ParamId::midas_eq_low_freq: eq_.setLoShelfFreqNorm(v); break;
        case spec::ParamId::midas_eq_low_mid_gain: eq_.setLoMidGainNorm(v); break;
        case spec::ParamId::midas_eq_low_mid_freq: eq_.setLoMidFreqNorm(v); break;
        case spec::ParamId::midas_eq_low_mid_q: eq_.setLoMidQNorm(v); break;
        case spec::ParamId::midas_eq_high_mid_gain: eq_.setHiMidGainNorm(v); break;
        case spec::ParamId::midas_eq_high_mid_freq: eq_.setHiMidFreqNorm(v); break;
        case spec::ParamId::midas_eq_high_mid_q: eq_.setHiMidQNorm(v); break;
        case spec::ParamId::midas_eq_high_shelf_gain: eq_.setHiShelfGainNorm(v); break;
        case spec::ParamId::midas_eq_high_shelf_freq: eq_.setHiShelfFreqNorm(v); break;
        case spec::ParamId::midas_eq_eq_in: eq_.setEqIn(v >= 0.5f); break;
        default: break;
    }
}

void MidasEqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    std::array<float, kSubBlockSize> silence{};
    const float* inL = inputs != nullptr ? inputs[0].data[0] : silence.data();
    const float* inR = inputs != nullptr ? inputs[1].data[0] : silence.data();
    setStereoActive(outputs);
    eq_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
}

void BitrazerVcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    filter_.prepare(sampleRate_);
    filter_.loadTable(abd::lutdsp::models::roland_aira_bitrazer_filter, 8, 4);
    filter_.setMode(abd::dsp::FilterMode::LowPass);
    updateFilter(0.0f);
    filter_.reset();
}

void BitrazerVcfModule::reset() noexcept
{
    filter_.reset();
}

void BitrazerVcfModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::bitrazer_vcf_cutoff:
            cutoff_ = std::clamp(value, 0.0f, 1.0f);
            updateFilter(0.0f);
            break;
        case spec::ParamId::bitrazer_vcf_resonance:
            resonance_ = std::clamp(value, 0.0f, 1.0f);
            updateFilter(0.0f);
            break;
        case spec::ParamId::bitrazer_vcf_drive:
            drive_ = std::clamp(value, 0.0f, 1.0f);
            break;
        default:
            break;
    }
}

void BitrazerVcfModule::updateFilter(float cutoffCv) noexcept
{
    const float norm = std::clamp(cutoff_ + cutoffCv * 0.35f, 0.0f, 1.0f);
    filter_.setCutoff(abd::dsp::cutoffHzFromNormalized(norm));
    filter_.setResonance(resonance_);
}

void BitrazerVcfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    float cv = 0.0f;
    if (inputs != nullptr)
    {
        for (std::uint32_t i = 0; i < n; ++i) cv += inputs[1].data[0][i];
        if (n > 0) cv /= static_cast<float>(n);
    }
    updateFilter(std::clamp(cv, -1.0f, 1.0f));

    const float gain = 1.0f + drive_ * 7.0f;
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = std::tanh(inputSample(inputs, 0, i) * gain);
        outputs[0].data[0][i] = static_cast<float>(filter_.processSample(static_cast<double>(in)));
    }
}

} // namespace abd::axmod::dsp
