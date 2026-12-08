#include "Modules/Wave1Modules.h"
#include "Core/Polyphony.h"
#include "DspCore/DspMath.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
inline constexpr float kC4Hz = 261.6255653f;

abd::synth::OscWaveform toOscWaveform(int idx) noexcept
{
    switch (idx)
    {
        case 0: return abd::synth::OscWaveform::Sine;
        case 1: return abd::synth::OscWaveform::Triangle;
        case 3:
        case 4: return abd::synth::OscWaveform::Rectangle;
        default: return abd::synth::OscWaveform::Sawtooth;
    }
}
} // namespace

void VcoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (std::size_t v = 0; v < kMaxPolyVoices; ++v)
    {
        osc_[v].prepare(sampleRate);
        subOsc_[v].prepare(sampleRate);
    }
    pwSmoother_.reset(sampleRate, 0.005);
    pwSmoother_.setCurrentAndTargetValue(pulseWidth_);
    reset();
}

void VcoModule::reset() noexcept
{
    for (std::size_t v = 0; v < kMaxPolyVoices; ++v)
    {
        osc_[v].reset();
        subOsc_[v].reset();
        subOsc_[v].setWaveform(abd::synth::OscWaveform::Rectangle);
        subOsc_[v].setPulseWidth(0.5);
        prevGate_[v] = 0.0f;
    }
    pwSmoother_.setCurrentAndTargetValue(pulseWidth_);
    lastChannels_ = 1;
}

void VcoModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vco_waveform:
            waveform_ = std::clamp(static_cast<int>(std::lround(value)), 0, 4);
            for (auto& osc : osc_) osc.setWaveform(toOscWaveform(waveform_));
            break;
        case spec::ParamId::vco_coarse:
            coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
            break;
        case spec::ParamId::vco_fine:
            fineCents_ = std::clamp(value, -100.0f, 100.0f);
            break;
        case spec::ParamId::vco_pulse_width:
            pulseWidth_ = std::clamp(value, 0.05f, 0.95f);
            pwSmoother_.setTargetValue(pulseWidth_);
            break;
        case spec::ParamId::vco_fm_amount:
            fmAmount_ = std::clamp(value, 0.0f, 1.0f);
            break;
        default:
            break;
    }
}

void VcoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 5);
    setOutputChannels(outputs, 2, channels);

    if (channels < lastChannels_)
    {
        for (std::uint32_t v = channels; v < lastChannels_; ++v)
        {
            osc_[v].reset();
            subOsc_[v].reset();
            prevGate_[v] = 0.0f;
        }
    }
    lastChannels_ = channels;

    const double baseSemis = static_cast<double>(coarseSemitones_) + static_cast<double>(fineCents_) * 0.01;
    const float baseOctOffset = static_cast<float>(baseSemis / 12.0);
    const bool isSquareFixed = (waveform_ == 3);

    for (std::uint32_t channel = 0; channel < channels; ++channel)
        osc_[channel].setWaveform(toOscWaveform(waveform_));

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float smoothedPw = pwSmoother_.getNextValue();
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            auto& osc = osc_[channel];
            auto& subOsc = subOsc_[channel];
            const float vOct = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            const float fm = inputs ? readVoiceSample(inputs[1], channel, i) : 0.0f;
            const float pwm = inputs ? readVoiceSample(inputs[2], channel, i) : 0.0f;
            const float syncSig = inputs ? readVoiceSample(inputs[3], channel, i) : 0.0f;
            const float amp = inputs ? readVoiceSample(inputs[4], channel, i) : 0.0f;
            const float ampGain = std::clamp(1.0f + amp, 0.0f, 2.0f);

            if (syncSig > 0.5f && prevGate_[channel] <= 0.5f)
            {
                osc.reset();
                subOsc.reset();
            }
            prevGate_[channel] = syncSig;

            const float pw = isSquareFixed ? 0.5f : std::clamp(smoothedPw + pwm * 0.45f, 0.05f, 0.95f);
            osc.setPulseWidth(static_cast<double>(pw));

            const float expOct = std::clamp(vOct + baseOctOffset + fm * fmAmount_ * 2.0f, -6.0f, 6.0f);
            const double hz = static_cast<double>(kC4Hz) * static_cast<double>(abd::dsp::exp2(expOct));
            osc.setFrequency(hz);
            subOsc.setFrequency(hz * 0.5);

            outputs[0].data[channel][i] = PortBus::sanitizeSample(static_cast<float>(osc.processSample()) * ampGain);
            outputs[1].data[channel][i] = PortBus::sanitizeSample(static_cast<float>(subOsc.processSample()) * ampGain);
        }
    }
}

void VcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (std::size_t v = 0; v < kMaxPolyVoices; ++v)
    {
        ladder_[v].prepare(sampleRate);
    }
    cutoffSmoother_.reset(sampleRate, 0.008);
    cutoffSmoother_.setCurrentAndTargetValue(cutoffHz_);
    reset();
}

void VcfModule::reset() noexcept
{
    for (auto& ladder : ladder_) ladder.reset();
    cutoffSmoother_.setCurrentAndTargetValue(cutoffHz_);
    lastChannels_ = 1;
}

void VcfModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vcf_mode:
            mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
            break;
        case spec::ParamId::vcf_cutoff:
            cutoffHz_ = std::clamp(value, 20.0f, 20000.0f);
            cutoffSmoother_.setTargetValue(cutoffHz_);
            break;
        case spec::ParamId::vcf_resonance:
            resonance_ = std::clamp(value, 0.0f, 1.0f);
            for (auto& ladder : ladder_) ladder.setResonance(resonance_);
            break;
        case spec::ParamId::vcf_drive:
            drive_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::vcf_keytrack:
            keytrack_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::vcf_cv_amount:
            cvAmount_ = std::clamp(value, -1.0f, 1.0f);
            break;
        default:
            break;
    }
}

void VcfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    if (channels < lastChannels_)
    {
        for (std::uint32_t v = channels; v < lastChannels_; ++v)
            ladder_[v].reset();
    }
    lastChannels_ = channels;

    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        auto& ladder = ladder_[channel];
        switch (mode_)
        {
            case 1: ladder.setPoleMode(1); ladder.setSubMode(0); break; // LP12
            case 2: ladder.setPoleMode(0); ladder.setSubMode(1); break; // BP
            case 3: ladder.setPoleMode(0); ladder.setSubMode(2); break; // HP
            default: ladder.setPoleMode(0); ladder.setSubMode(0); break; // LP24
        }
    }

    const float driveGain = 1.0f + drive_ * 3.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float baseCut = cutoffSmoother_.getNextValue();
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            auto& ladder = ladder_[channel];
            const float inSig = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            const float cutCv = inputs ? readVoiceSample(inputs[1], channel, i) : 0.0f;
            const float resCv = inputs ? readVoiceSample(inputs[2], channel, i) : 0.0f;
            const float vOct = inputs ? readVoiceSample(inputs[3], channel, i) : 0.0f;

            const float modOct = std::clamp(cutCv * cvAmount_ * 4.0f + vOct * keytrack_, -5.0f, 6.0f);
            ladder.setCutoff(baseCut * abd::dsp::exp2(modOct));
            ladder.setResonance(std::clamp(resonance_ + resCv * 0.5f, 0.0f, 1.0f));

            const float driven = (drive_ > 0.001f) ? abd::dsp::tanh(inSig * driveGain) : inSig;
            outputs[0].data[channel][i] = PortBus::sanitizeSample(ladder.process(driven));
        }
    }
}

} // namespace abd::axmod::dsp
