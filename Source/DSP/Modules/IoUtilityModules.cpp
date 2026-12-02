#include "Modules/Wave1Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void VcaModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    gainSmoother_.reset(sampleRate, 0.005);
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void VcaModule::reset() noexcept
{
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void VcaModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vca_gain:
            gain_ = std::clamp(value, 0.0f, 1.0f);
            gainSmoother_.setTargetValue(gain_);
            break;
        case spec::ParamId::vca_cv_amount:
            cvAmount_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::vca_curve:
            curve_ = (value >= 0.5f) ? 1 : 0;
            break;
        default:
            break;
    }
}

void VcaModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float inSig = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float cv = inputs ? std::clamp(PortBus::sanitizeSample(inputs[1].data[0][i]), 0.0f, 1.0f) : 1.0f;
        const float g = gainSmoother_.getNextValue();
        const float envMod = (1.0f - cvAmount_) + cvAmount_ * cv;
        const float total = std::clamp(g * envMod, 0.0f, 1.0f);
        const float curved = (curve_ == 1) ? (total * total) : total;
        outputs[0].data[0][i] = inSig * curved;
    }
}

void MixerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (int i = 0; i < 4; ++i)
    {
        smoothers_[i].reset(sampleRate, 0.005);
        smoothers_[i].setCurrentAndTargetValue(gains_[i]);
    }
    smoothers_[4].reset(sampleRate, 0.005);
    smoothers_[4].setCurrentAndTargetValue(master_);
    const double coeff = 1.0 - (6.283185307179586 * 5.0 / std::max(1000.0, sampleRate));
    dcR_ = static_cast<float>(std::clamp(coeff, 0.9, 0.99995));
    reset();
}

void MixerModule::reset() noexcept
{
    dcXPrev_ = 0.0f;
    dcYPrev_ = 0.0f;
}

void MixerModule::setParam(spec::ParamId param, float value) noexcept
{
    const float clamped = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::mixer_gain_1: gains_[0] = clamped; smoothers_[0].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_2: gains_[1] = clamped; smoothers_[1].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_3: gains_[2] = clamped; smoothers_[2].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_4: gains_[3] = clamped; smoothers_[3].setTargetValue(clamped); break;
        case spec::ParamId::mixer_master: master_ = clamped; smoothers_[4].setTargetValue(clamped); break;
        case spec::ParamId::mixer_dc_coupling: dcCoupled_ = (value >= 0.5f); break;
        default: break;
    }
}

void MixerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        float sum = 0.0f;
        for (int ch = 0; ch < 4; ++ch)
        {
            const float inVal = inputs ? PortBus::sanitizeSample(inputs[ch].data[0][i]) : 0.0f;
            sum += inVal * smoothers_[ch].getNextValue();
        }
        float out = sum * smoothers_[4].getNextValue();
        if (!dcCoupled_)
        {
            const float y = out - dcXPrev_ + dcR_ * dcYPrev_;
            dcXPrev_ = out;
            dcYPrev_ = PortBus::sanitizeSample(y);
            out = dcYPrev_;
        }
        outputs[0].data[0][i] = out;
    }
}

void VuScopeModule::prepare(double, std::uint32_t) noexcept { reset(); }

void VuScopeModule::reset() noexcept
{
    writeIdx_.store(0, std::memory_order_relaxed);
    readIdx_.store(0, std::memory_order_relaxed);
    lastRms_.store(0.0f, std::memory_order_relaxed);
    clipped_.store(false, std::memory_order_relaxed);
}

void VuScopeModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::vu_scope_gain) gain_ = std::clamp(value, 0.1f, 4.0f);
}

void VuScopeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;

    float sumSq = 0.0f;
    bool hitClip = false;
    std::size_t w = writeIdx_.load(std::memory_order_relaxed);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float x = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = x;

        const float scaled = x * gain_;
        sumSq += scaled * scaled;
        if (std::abs(scaled) > 1.0f) hitClip = true;
        ring_[w & kScopeRingMask] = scaled;
        ++w;
    }

    writeIdx_.store(w, std::memory_order_release);
    if (n > 0) lastRms_.store(std::sqrt(sumSq / static_cast<float>(n)), std::memory_order_relaxed);
    clipped_.store(hitClip, std::memory_order_relaxed);
}

std::size_t VuScopeModule::readScope(float* dst, std::size_t maxSamples) noexcept
{
    if (!dst || maxSamples == 0) return 0;
    std::size_t r = readIdx_.load(std::memory_order_relaxed);
    const std::size_t w = writeIdx_.load(std::memory_order_acquire);
    if ((w - r) > kScopeRingCap) r = w - kScopeRingCap;
    const std::size_t count = std::min(maxSamples, w - r);
    for (std::size_t i = 0; i < count; ++i)
    {
        dst[i] = ring_[(r + i) & kScopeRingMask];
    }
    readIdx_.store(r + count, std::memory_order_release);
    return count;
}

void AudioInModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    gainSmoother_.reset(sampleRate, 0.005);
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void AudioInModule::reset() noexcept { gainSmoother_.setCurrentAndTargetValue(gain_); }

void AudioInModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_in_gain)
    {
        gain_ = std::clamp(value, 0.0f, 2.0f);
        gainSmoother_.setTargetValue(gain_);
    }
}

void AudioInModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float g = gainSmoother_.getNextValue();
        outputs[0].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) * g : 0.0f;
        outputs[1].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) * g : 0.0f;
    }
}

void AudioOutModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    levelSmoother_.reset(sampleRate, 0.005);
    levelSmoother_.setCurrentAndTargetValue(level_);
}

void AudioOutModule::reset() noexcept { levelSmoother_.setCurrentAndTargetValue(level_); }

void AudioOutModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_out_level)
    {
        level_ = std::clamp(value, 0.0f, 1.0f);
        levelSmoother_.setTargetValue(level_);
    }
    else if (param == spec::ParamId::audio_out_pan)
    {
        pan_ = std::clamp(value, -1.0f, 1.0f);
    }
}

void AudioOutModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float panL = std::clamp(1.0f - std::max(0.0f, pan_), 0.0f, 1.0f);
    const float panR = std::clamp(1.0f + std::min(0.0f, pan_), 0.0f, 1.0f);
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float lvl = levelSmoother_.getNextValue();
        const float inL = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float inR = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = inL * lvl * panL;
        outputs[1].data[0][i] = inR * lvl * panR;
    }
}

std::shared_ptr<IModuleDsp> createWave1Module(spec::ModuleId id)
{
    switch (id)
    {
        case spec::ModuleId::midi_cv: return std::make_shared<MidiCvModule>();
        case spec::ModuleId::vco: return std::make_shared<VcoModule>();
        case spec::ModuleId::vcf: return std::make_shared<VcfModule>();
        case spec::ModuleId::vca: return std::make_shared<VcaModule>();
        case spec::ModuleId::adsr: return std::make_shared<AdsrModule>();
        case spec::ModuleId::lfo: return std::make_shared<LfoModule>();
        case spec::ModuleId::mixer: return std::make_shared<MixerModule>();
        case spec::ModuleId::vu_scope: return std::make_shared<VuScopeModule>();
        case spec::ModuleId::audio_in: return std::make_shared<AudioInModule>();
        case spec::ModuleId::audio_out: return std::make_shared<AudioOutModule>();
        case spec::ModuleId::clock_sync: return std::make_shared<ClockSyncModule>();
    }
    return nullptr;
}

} // namespace abd::axmod::dsp
