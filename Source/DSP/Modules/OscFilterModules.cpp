#include "Modules/Wave1Modules.h"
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
    osc_.prepare(sampleRate);
    subOsc_.prepare(sampleRate);
    pwSmoother_.reset(sampleRate, 0.005);
    reset();
}

void VcoModule::reset() noexcept
{
    osc_.reset();
    subOsc_.reset();
    subOsc_.setWaveform(abd::synth::OscWaveform::Rectangle);
    subOsc_.setPulseWidth(0.5);
    prevGate_ = 0.0f;
}

void VcoModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vco_waveform:
            waveform_ = std::clamp(static_cast<int>(std::lround(value)), 0, 4);
            osc_.setWaveform(toOscWaveform(waveform_));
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
    const double baseSemis = static_cast<double>(coarseSemitones_) + static_cast<double>(fineCents_) * 0.01;
    const float baseOctOffset = static_cast<float>(baseSemis / 12.0);
    const bool isSquareFixed = (waveform_ == 3);

    osc_.setWaveform(toOscWaveform(waveform_));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float vOct = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float fm = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float pwm = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
        const float syncSig = inputs ? PortBus::sanitizeSample(inputs[3].data[0][i]) : 0.0f;

        if (syncSig > 0.5f && prevGate_ <= 0.5f)
        {
            osc_.reset();
            subOsc_.reset();
        }
        prevGate_ = syncSig;

        const float pw = isSquareFixed ? 0.5f : std::clamp(pwSmoother_.getNextValue() + pwm * 0.45f, 0.05f, 0.95f);
        osc_.setPulseWidth(static_cast<double>(pw));

        const float expOct = std::clamp(vOct + baseOctOffset + fm * fmAmount_ * 2.0f, -6.0f, 6.0f);
        const double hz = static_cast<double>(kC4Hz) * static_cast<double>(abd::dsp::exp2(expOct));
        osc_.setFrequency(hz);
        subOsc_.setFrequency(hz * 0.5);

        outputs[0].data[0][i] = PortBus::sanitizeSample(static_cast<float>(osc_.processSample()));
        outputs[1].data[0][i] = PortBus::sanitizeSample(static_cast<float>(subOsc_.processSample()));
    }
}

void VcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    ladder_.prepare(sampleRate);
    cutoffSmoother_.reset(sampleRate, 0.008);
    reset();
}

void VcfModule::reset() noexcept
{
    ladder_.reset();
    cutoffSmoother_.setCurrentAndTargetValue(cutoffSmoother_.getCurrentValue());
}

void VcfModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vcf_mode:
            mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
            break;
        case spec::ParamId::vcf_cutoff:
            cutoffSmoother_.setTargetValue(std::clamp(value, 20.0f, 20000.0f));
            break;
        case spec::ParamId::vcf_resonance:
            resonance_ = std::clamp(value, 0.0f, 1.0f);
            ladder_.setResonance(resonance_);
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
    outputs[0].activeChannels = 1;

    switch (mode_)
    {
        case 1: ladder_.setPoleMode(1); ladder_.setSubMode(0); break; // LP12
        case 2: ladder_.setPoleMode(0); ladder_.setSubMode(1); break; // BP
        case 3: ladder_.setPoleMode(0); ladder_.setSubMode(2); break; // HP
        default: ladder_.setPoleMode(0); ladder_.setSubMode(0); break; // LP24
    }

    const float driveGain = 1.0f + drive_ * 3.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float inSig = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float cutCv = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float resCv = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
        const float vOct = inputs ? PortBus::sanitizeSample(inputs[3].data[0][i]) : 0.0f;

        const float baseCut = cutoffSmoother_.getNextValue();
        const float modOct = std::clamp(cutCv * cvAmount_ * 4.0f + vOct * keytrack_, -5.0f, 6.0f);
        ladder_.setCutoff(baseCut * abd::dsp::exp2(modOct));
        ladder_.setResonance(std::clamp(resonance_ + resCv * 0.5f, 0.0f, 1.0f));

        const float driven = (drive_ > 0.001f) ? abd::dsp::tanh(inSig * driveGain) : inSig;
        outputs[0].data[0][i] = PortBus::sanitizeSample(ladder_.process(driven));
    }
}

} // namespace abd::axmod::dsp
