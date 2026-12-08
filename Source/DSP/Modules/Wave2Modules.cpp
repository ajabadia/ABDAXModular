#include "Modules/Wave2Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
inline float nextWhite(std::uint32_t& state) noexcept
{
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    const float u = static_cast<float>(state & 0x00FFFFFFu) / static_cast<float>(0x01000000u);
    return u * 2.0f - 1.0f;
}
} // namespace

void NoiseShModule::prepare(double, std::uint32_t) noexcept { reset(); }
void NoiseShModule::reset() noexcept { heldValue_ = 0.0f; prevTrig_ = 0.0f; pink_.fill(0.0f); }
void NoiseShModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::noise_sh_mode) mode_ = (value >= 0.5f) ? 1 : 0;
}

void NoiseShModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float white = nextWhite(rngState_);
        float noise = white;
        if (mode_ == 1)
        {
            pink_[0] = 0.99886f * pink_[0] + white * 0.0555179f;
            pink_[1] = 0.99332f * pink_[1] + white * 0.0750759f;
            pink_[2] = 0.96900f * pink_[2] + white * 0.1538520f;
            pink_[3] = 0.86650f * pink_[3] + white * 0.3104856f;
            pink_[4] = 0.55000f * pink_[4] + white * 0.5329522f;
            pink_[5] = -0.7616f * pink_[5] - white * 0.0168980f;
            noise = (pink_[0] + pink_[1] + pink_[2] + pink_[3] + pink_[4] + pink_[5] + pink_[6] + white * 0.5362f) * 0.11f;
            pink_[6] = white * 0.115926f;
        }
        const float trig = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        if (trig > 0.5f && prevTrig_ <= 0.5f) heldValue_ = noise;
        prevTrig_ = trig;
        outputs[0].data[0][i] = (inputs && trig > 0.0f) ? heldValue_ : noise;
    }
}

void AttenuverterModule::prepare(double, std::uint32_t) noexcept {}
void AttenuverterModule::reset() noexcept {}
void AttenuverterModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::attenuverter_atten) atten_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::attenuverter_offset) offset_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::attenuverter_mode) mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2);
}

void AttenuverterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    const float gain = (mode_ == 0) ? (atten_ * 2.0f - 1.0f) : (mode_ == 1 ? atten_ : 1.0f);
    const float off = (mode_ == 2) ? 0.0f : (offset_ * 2.0f - 1.0f);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in1 = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float in2 = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float out = std::clamp((in1 + in2) * gain + off, -1.0f, 1.0f);
        outputs[0].data[0][i] = out;
        outputs[1].data[0][i] = out;
    }
}

void SlewGlideModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    slew_.prepare(static_cast<float>(sampleRate > 1000.0 ? sampleRate : 48000.0));
    slew_.setParams(riseMs_, fallMs_, shape_);
}
void SlewGlideModule::reset() noexcept { slew_.reset(0.0f); }
void SlewGlideModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::slew_glide_rise) riseMs_ = std::clamp(value, 0.2f, 10000.0f);
    else if (param == spec::ParamId::slew_glide_fall) fallMs_ = std::clamp(value, 0.2f, 10000.0f);
    else if (param == spec::ParamId::slew_glide_mode) shape_ = std::clamp(value - 1.0f, -1.0f, 1.0f);
    slew_.setParams(riseMs_, fallMs_, shape_);
}

void SlewGlideModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = slew_.processSample(in);
    }
}

void QuantizerModule::prepare(double, std::uint32_t) noexcept {}
void QuantizerModule::reset() noexcept {}
void QuantizerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::quantizer_scale) scale_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
    else if (param == spec::ParamId::quantizer_tonic) transposeSemitones_ = std::clamp(value, -12.0f, 12.0f);
}

void QuantizerModule::setTuningTable(const float* table128) noexcept
{
    if (table128 == nullptr)
    {
        hasCustomTuning_.store(false, std::memory_order_release);
        return;
    }
    for (std::size_t i = 0; i < 128; ++i)
        customTable_[i] = std::isfinite(table128[i]) ? table128[i] : 0.0f;
    hasCustomTuning_.store(true, std::memory_order_release);
}

void QuantizerModule::resetTuningTable() noexcept
{
    hasCustomTuning_.store(false, std::memory_order_release);
}

void QuantizerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    static constexpr std::array<std::uint16_t, 4> kScaleMasks{0x0FFFu, 0x0AB5u, 0x05ADu, 0x0295u};
    const std::uint16_t mask = kScaleMasks[static_cast<std::size_t>(scale_)];
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const bool useCustom = hasCustomTuning_.load(std::memory_order_acquire);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float vOct = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        if (useCustom)
        {
            float best = customTable_[0];
            float bestDist = std::abs(vOct - best);
            for (std::size_t k = 1; k < 128; ++k)
            {
                const float d = std::abs(vOct - customTable_[k]);
                if (d < bestDist) { bestDist = d; best = customTable_[k]; }
            }
            outputs[0].data[0][i] = best + transposeSemitones_ / 12.0f;
            continue;
        }
        int semi = static_cast<int>(std::lround(vOct * 12.0f));
        for (int step = 0; step < 12; ++step)
        {
            const int note = ((semi % 12) + 12) % 12;
            if ((mask & (1u << note)) != 0u) break;
            ++semi;
        }
        outputs[0].data[0][i] = (static_cast<float>(semi) + transposeSemitones_) / 12.0f;
    }
}

void EnvFollowerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}
void EnvFollowerModule::reset() noexcept { env_ = 0.0f; }
void EnvFollowerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::env_follower_attack) attackMs_ = std::clamp(value, 0.5f, 500.0f);
    else if (param == spec::ParamId::env_follower_release) releaseMs_ = std::clamp(value, 1.0f, 2000.0f);
}

void EnvFollowerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const float attCoef = std::exp(-1000.0f / (attackMs_ * static_cast<float>(sampleRate_)));
    const float relCoef = std::exp(-1000.0f / (releaseMs_ * static_cast<float>(sampleRate_)));
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float x = inputs ? std::fabs(PortBus::sanitizeSample(inputs[0].data[0][i])) * gain_ : 0.0f;
        const float c = (x > env_) ? attCoef : relCoef;
        env_ = c * env_ + (1.0f - c) * x;
        outputs[0].data[0][i] = std::clamp(env_, 0.0f, 1.0f);
    }
}

void MidiMonitorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[0].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
    }
}

} // namespace abd::axmod::dsp
