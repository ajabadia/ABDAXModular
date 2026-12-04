#include "Modules/Wave3Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void JunoVcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    vcf_.prepare(sampleRate > 1000.0 ? sampleRate : 48000.0);
}

void JunoVcfModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::juno_vcf_cutoff) cutoffHz_ = std::clamp(value, 20.0f, 18000.0f);
    else if (param == spec::ParamId::juno_vcf_resonance) resonance_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::juno_vcf_drive) drive_ = std::clamp(value, 0.0f, 1.0f);
}

void JunoVcfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float gain = 1.0f + drive_ * 2.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) * gain : 0.0f;
        outputs[0].data[0][i] = vcf_.process(in, cutoffHz_, resonance_);
    }
}

void Tb303VcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    vcf_.prepare(sampleRate > 1000.0 ? sampleRate : 48000.0);
    vcf_.setCutoff(cutoffHz_);
    vcf_.setResonance(resonance_);
}

void Tb303VcfModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::tb303_vcf_cutoff)
    {
        cutoffHz_ = std::clamp(value, 20.0f, 18000.0f);
        vcf_.setCutoff(cutoffHz_);
    }
    else if (param == spec::ParamId::tb303_vcf_resonance)
    {
        resonance_ = std::clamp(value, 0.0f, 1.0f);
        vcf_.setResonance(resonance_);
    }
}

void Tb303VcfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = static_cast<float>(vcf_.processSample(static_cast<double>(in)));
    }
}

void Ms20VcfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    vcf_.prepare(sampleRate > 1000.0 ? sampleRate : 48000.0);
    vcf_.setCutoff(cutoffHz_);
    vcf_.setResonance(resonance_);
}

void Ms20VcfModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::ms20_vcf_cutoff)
    {
        cutoffHz_ = std::clamp(value, 20.0f, 18000.0f);
        vcf_.setCutoff(cutoffHz_);
    }
    else if (param == spec::ParamId::ms20_vcf_resonance)
    {
        resonance_ = std::clamp(value, 0.0f, 1.0f);
        vcf_.setResonance(resonance_);
    }
}

void Ms20VcfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = static_cast<float>(vcf_.processSample(static_cast<double>(in)));
    }
}

void EnvAnalogModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    env_.setSampleRate(sampleRate > 1000.0 ? sampleRate : 48000.0);
    env_.setParameters(a_, d_, s_, r_);
}

void EnvAnalogModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::env_analog_attack) a_ = std::clamp(value, 0.001f, 10.0f);
    else if (param == spec::ParamId::env_analog_decay) d_ = std::clamp(value, 0.001f, 10.0f);
    else if (param == spec::ParamId::env_analog_sustain) s_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::env_analog_release) r_ = std::clamp(value, 0.001f, 15.0f);
    env_.setParameters(a_, d_, s_, r_);
}

void EnvAnalogModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool gate = inputs && (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f);
        if (gate && !prevGate_) env_.trigger();
        else if (!gate && prevGate_) env_.release();
        prevGate_ = gate;
        outputs[0].data[0][i] = env_.nextSample();
    }
}

void LfoAnalogModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    lfo_.prepare(sampleRate > 1000.0 ? sampleRate : 48000.0);
}

void LfoAnalogModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::lfo_analog_rate) lfo_.setRateHz(std::clamp(value, 0.02f, 40.0f));
    else if (param == spec::ParamId::lfo_analog_waveform) lfo_.setShape(std::clamp(static_cast<int>(std::lround(value)), 0, 4));
}

void LfoAnalogModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[0].data[0][i] = lfo_.nextSample();
    }
}

void MinMgVcoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    osc_.prepare(sampleRate > 1000.0 ? sampleRate : 48000.0);
}

void MinMgVcoModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::minmg_vco_coarse) coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
    else if (param == spec::ParamId::minmg_vco_fine) fineCents_ = std::clamp(value, -100.0f, 100.0f);
    else if (param == spec::ParamId::minmg_vco_pulse_width) osc_.setPulseWidth(std::clamp(value, 0.05f, 0.95f));
}

void MinMgVcoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 3; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float vOct = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float hz = 440.0f * std::pow(2.0f, (vOct * 12.0f + coarseSemitones_ + fineCents_ * 0.01f - 9.0f) / 12.0f);
        osc_.setFrequency(hz);
        const float sample = static_cast<float>(osc_.processSample());
        outputs[0].data[0][i] = sample;
        outputs[1].data[0][i] = sample;
        outputs[2].data[0][i] = sample;
    }
}

} // namespace abd::axmod::dsp
