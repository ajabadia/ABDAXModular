#include "Modules/Wave9Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

constexpr float kPi = 3.14159265358979323846f;

float sanitize(float value) noexcept
{
    return PortBus::sanitizeSample(value);
}

float wrap01(float phase) noexcept
{
    return phase - std::floor(phase);
}

float triangleWave(float phase01) noexcept
{
    return 1.0f - 2.0f * std::abs(2.0f * phase01 - 1.0f);
}

} // namespace

void FairCompModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? static_cast<float>(sampleRate) : 44100.0f;
    core_.prepare(sampleRate);
    core_.setTimeConstantLM(timeConstLM_);
    core_.setTimeConstantRS(timeConstRS_);
    core_.reset();
}

void FairCompModule::reset() noexcept
{
    core_.reset(); sidechainEnvelope_ = 0.0f;
}

void FairCompModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::fair_comp_input_gain_lm: core_.setInputGainLM(v); break;
        case spec::ParamId::fair_comp_threshold_lm: core_.setThresholdLM(v); break;
        case spec::ParamId::fair_comp_time_const_lm:
            timeConstLM_ = v;
            core_.setTimeConstantLM(v);
            break;
        case spec::ParamId::fair_comp_dc_bias_lm: core_.setDcBiasLM(v); break;
        case spec::ParamId::fair_comp_output_gain_lm: core_.setOutputGainLM(v); break;
        case spec::ParamId::fair_comp_input_gain_rs: core_.setInputGainRS(v); break;
        case spec::ParamId::fair_comp_threshold_rs: core_.setThresholdRS(v); break;
        case spec::ParamId::fair_comp_time_const_rs:
            timeConstRS_ = v;
            core_.setTimeConstantRS(v);
            break;
        case spec::ParamId::fair_comp_dc_bias_rs: core_.setDcBiasRS(v); break;
        case spec::ParamId::fair_comp_output_gain_rs: core_.setOutputGainRS(v); break;
        case spec::ParamId::fair_comp_bias_balance: core_.setBiasBalance(v); break;
        case spec::ParamId::fair_comp_mode:
            core_.setMode(static_cast<int>(std::lround(std::clamp(value, 0.0f, 3.0f))));
            break;
        default: break;
    }
}

void FairCompModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1; outputs[1].activeChannels = 1; outputs[2].activeChannels = 1; outputs[3].activeChannels = 1;

    const bool sidechainConnected = inputs && inputs[2].activeChannels > 0;
    float silence[kSubBlockSize] = {};
    const float* inL = inputs ? inputs[0].data[0] : silence; const float* inR = inputs ? inputs[1].data[0] : silence;
    if (!sidechainConnected)
    {
        core_.process(inL, inR, outputs[0].data[0], outputs[1].data[0], static_cast<int>(n));
    }
    else
    {
        const float* sc = inputs[2].data[0]; float* outL = outputs[0].data[0]; float* outR = outputs[1].data[0];
        static constexpr float kAttack[6] = {0.0002f,0.0002f,0.0004f,0.0008f,0.0002f,0.0004f};
        static constexpr float kRelease[6] = {0.3f,0.8f,2.0f,5.0f,8.0f,15.0f};
        const int tc = 1 + static_cast<int>(timeConstLM_ * 5.0f); const int tcIdx = std::clamp(tc - 1, 0, 5);
        const float attCoeff = 1.0f - std::exp(-1.0f / (kAttack[tcIdx] * sampleRate_)); const float relCoeff = 1.0f - std::exp(-1.0f / (kRelease[tcIdx] * sampleRate_));
        const float inGainDb = -20.0f + inputGainLM_ * 20.0f; const float inGain = std::pow(10.0f, inGainDb / 20.0f);
        const float thresholdDb = -40.0f + thresholdLM_ * 40.0f; const float outputGainLin = std::pow(10.0f, (-18.0f + outputGainLM_ * 24.0f) / 20.0f);
        const float ratio = 2.0f + dcBiasLM_ * 28.0f; const float kneeDb = 20.0f - dcBiasLM_ * 18.0f; const float halfKnee = kneeDb * 0.5f;
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float scIn = sanitize(sc ? sc[i] : 0.0f); const float absSc = std::abs(scIn * inGain);
            if (absSc > sidechainEnvelope_) sidechainEnvelope_ += attCoeff * (absSc - sidechainEnvelope_); else sidechainEnvelope_ += relCoeff * (absSc - sidechainEnvelope_);
            const float envDb = 20.0f * std::log10(std::max(1e-5f, sidechainEnvelope_)); float gainReductionDb = 0.0f;
            if (envDb > thresholdDb - halfKnee)
            {
                if (envDb < thresholdDb + halfKnee) { const float kneeDiff = envDb - (thresholdDb - halfKnee); gainReductionDb = (1.0f - 1.0f / ratio) * kneeDiff * kneeDiff / (2.0f * kneeDb); }
                else gainReductionDb = (1.0f - 1.0f / ratio) * (envDb - thresholdDb);
            }
            const float gain = outputGainLin * std::pow(10.0f, -gainReductionDb / 20.0f); const float left = sanitize(inL ? inL[i] : 0.0f); const float right = sanitize(inR ? inR[i] : 0.0f);
            outL[i] = sanitize(left * inGain * gain); outR[i] = sanitize(right * inGain * gain); // la ganancia de entrada sigue aplicada
        }
    }
    for (std::uint32_t i = 0; i < n; ++i) { outputs[2].data[0][i] = outputs[0].data[0][i]; outputs[3].data[0][i] = outputs[1].data[0][i]; }
}

void FreqShifterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    core_.prepare(sampleRate);
}

void FreqShifterModule::reset() noexcept
{
    core_.reset();
}

void FreqShifterModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::freq_shifter_mix: core_.setMixNorm(v); break;
        case spec::ParamId::freq_shifter_shift_norm: core_.setShiftNorm(v); break;
        case spec::ParamId::freq_shifter_lfo_rate: core_.setLfoRateNorm(v); break;
        case spec::ParamId::freq_shifter_lfo_depth: core_.setLfoDepthNorm(v); break;
        case spec::ParamId::freq_shifter_feedback: core_.setFeedbackNorm(v); break;
        default: break;
    }
}

void FreqShifterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    core_.process(inputs ? inputs[0].data[0] : nullptr,
                  inputs ? inputs[1].data[0] : nullptr,
                  outputs[0].data[0],
                  outputs[1].data[0],
                  static_cast<int>(n));
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void Ms2000EnsembleModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    bufferSize_ = std::clamp(static_cast<int>(sampleRate_ * 0.03) + 16, 128, kMaxDelaySamples);
    reset();
}

void Ms2000EnsembleModule::reset() noexcept
{
    delay_.fill(0.0f);
    writePos_ = 0;
    slowPhase_ = 0.0;
    fastPhase_ = 0.0;
}

void Ms2000EnsembleModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::ms2000_ensemble_speed) speed_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::ms2000_ensemble_depth) depth_ = std::clamp(value, 0.0f, 1.0f);
}

float Ms2000EnsembleModule::readDelay(float delaySamples) const noexcept
{
    float readPos = static_cast<float>(writePos_) - delaySamples;
    while (readPos < 0.0f) readPos += static_cast<float>(bufferSize_);
    const int index0 = static_cast<int>(readPos) % bufferSize_;
    const int index1 = (index0 + 1) % bufferSize_;
    const float fraction = readPos - std::floor(readPos);
    return delay_[static_cast<std::size_t>(index0)] * (1.0f - fraction)
         + delay_[static_cast<std::size_t>(index1)] * fraction;
}

void Ms2000EnsembleModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    const float sr = static_cast<float>(sampleRate_);
    const float slowRate = 0.35f + 1.25f * speed_;
    const float fastRate = 4.50f + 3.00f * speed_;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float inL = inputs ? sanitize(inputs[0].data[0][i]) : 0.0f;
        const float inR = inputs ? sanitize(inputs[1].data[0][i]) : 0.0f;
        delay_[static_cast<std::size_t>(writePos_)] = 0.35f * (inL + inR);

        slowPhase_ += static_cast<double>(slowRate / sr);
        if (slowPhase_ >= 1.0) slowPhase_ -= std::floor(slowPhase_);
        fastPhase_ += static_cast<double>(fastRate / sr);
        if (fastPhase_ >= 1.0) fastPhase_ -= std::floor(fastPhase_);

        const float fastTri = 0.20f * triangleWave(wrap01(static_cast<float>(fastPhase_)));
        const float mod1 = triangleWave(wrap01(static_cast<float>(slowPhase_))) + fastTri;
        const float mod2 = triangleWave(wrap01(static_cast<float>(slowPhase_ + 1.0 / 3.0))) + fastTri;
        const float mod3 = triangleWave(wrap01(static_cast<float>(slowPhase_ + 2.0 / 3.0))) - fastTri;

        const float baseDelay = 0.0050f * sr;
        const float sweep = 0.0035f * sr * depth_;
        const float tap1 = readDelay(std::max(1.0f, baseDelay + mod1 * sweep));
        const float tap2 = readDelay(std::max(1.0f, baseDelay + mod2 * sweep));
        const float tap3 = readDelay(std::max(1.0f, baseDelay + mod3 * sweep));

        writePos_ = (writePos_ + 1) % bufferSize_;

        const float wetL = (0.8f * tap1 + 0.4f * tap2 + 0.2f * tap3) * depth_;
        const float wetR = (0.2f * tap1 + 0.4f * tap2 + 0.8f * tap3) * depth_;
        const float dryGain = 1.0f - 0.5f * depth_;

        outputs[0].data[0][i] = sanitize(dryGain * inL + wetL);
        outputs[1].data[0][i] = sanitize(dryGain * inR + wetR);
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void NimbusGranularModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    bufferSize_ = std::clamp(static_cast<int>(sampleRate_ * 2.0), 1024, kMaxBufferSamples);
    reset();
}

void NimbusGranularModule::reset() noexcept
{
    ringL_.fill(0.0f);
    ringR_.fill(0.0f);
    grains_.fill(Grain{});
    writePos_ = 0;
    nextGrainIndex_ = 0;
    spawnCounter_ = 0;
}

void NimbusGranularModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::nimbus_granular_grain_size: grainSize_ = v; break;
        case spec::ParamId::nimbus_granular_density: density_ = v; break;
        case spec::ParamId::nimbus_granular_feedback: feedback_ = v; break;
        case spec::ParamId::nimbus_granular_pitch: pitch_ = v; break;
        case spec::ParamId::nimbus_granular_mix: mix_ = v; break;
        default: break;
    }
}

void NimbusGranularModule::spawnGrain() noexcept
{
    const float grainDuration = 0.02f + grainSize_ * 0.18f;
    int grainLength = static_cast<int>(sampleRate_ * grainDuration);
    grainLength = std::clamp(grainLength, 16, bufferSize_ / 2);

    Grain& grain = grains_[static_cast<std::size_t>(nextGrainIndex_)];
    grain.active = true;
    grain.readPos = static_cast<float>((writePos_ - grainLength + bufferSize_ * 2) % bufferSize_);
    grain.length = grainLength;
    grain.age = 0;
    grain.pitchRatio = std::pow(2.0f, (pitch_ - 0.5f) * 2.0f);
    grain.pan = 0.2f + 0.6f * (static_cast<float>(nextGrainIndex_ % 3) * 0.5f);
    grain.gain = 0.5f + 0.5f * density_;

    nextGrainIndex_ = (nextGrainIndex_ + 1) % kMaxGrains;
}

void NimbusGranularModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    if (bufferSize_ < 32)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float inL = inputs ? sanitize(inputs[0].data[0][i]) : 0.0f;
            const float inR = inputs ? sanitize(inputs[1].data[0][i]) : 0.0f;
            outputs[0].data[0][i] = inL;
            outputs[1].data[0][i] = inR;
            outputs[2].data[0][i] = inL;
            outputs[3].data[0][i] = inR;
        }
        return;
    }

    const int maxGrainCount = 1 + static_cast<int>(density_ * 7.0f);
    const float spawnRate = 0.3f + density_ * 0.7f;
    int samplesPerGrain = static_cast<int>(sampleRate_ / (spawnRate * 4.0f + 1.0f));
    samplesPerGrain = std::max(samplesPerGrain, 16);
    const float invMaxGrains = 1.0f / static_cast<float>(maxGrainCount);
    const float feedback = feedback_ * 0.4f;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float inL = inputs ? sanitize(inputs[0].data[0][i]) : 0.0f;
        const float inR = inputs ? sanitize(inputs[1].data[0][i]) : 0.0f;

        ringL_[static_cast<std::size_t>(writePos_)] = inL;
        ringR_[static_cast<std::size_t>(writePos_)] = inR;

        if (++spawnCounter_ >= samplesPerGrain)
        {
            spawnCounter_ = 0;
            int activeCount = 0;
            for (const Grain& grain : grains_)
                if (grain.active) ++activeCount;
            if (activeCount < maxGrainCount) spawnGrain();
        }

        float wetL = 0.0f;
        float wetR = 0.0f;
        for (Grain& grain : grains_)
        {
            if (!grain.active) continue;

            const int index = static_cast<int>(grain.readPos) % bufferSize_;
            const int next = (index + 1) % bufferSize_;
            const float fraction = grain.readPos - static_cast<float>(index);
            const float sampleL = ringL_[static_cast<std::size_t>(index)] * (1.0f - fraction)
                                + ringL_[static_cast<std::size_t>(next)] * fraction;
            const float sampleR = ringR_[static_cast<std::size_t>(index)] * (1.0f - fraction)
                                + ringR_[static_cast<std::size_t>(next)] * fraction;

            const float progress = static_cast<float>(grain.age) / static_cast<float>(grain.length);
            const float envelope = 0.5f * (1.0f + std::cos(kPi * progress));
            const float grainGain = envelope * grain.gain;
            const float panL = std::cos(0.5f * kPi * (1.0f - grain.pan));
            const float panR = std::sin(0.5f * kPi * (1.0f - grain.pan));

            wetL += sampleL * grainGain * panL;
            wetR += sampleR * grainGain * panR;

            grain.readPos += grain.pitchRatio;
            ++grain.age;
            if (grain.age >= grain.length) grain.active = false;
        }

        wetL *= invMaxGrains;
        wetR *= invMaxGrains;

        ringL_[static_cast<std::size_t>(writePos_)] = std::tanh(ringL_[static_cast<std::size_t>(writePos_)] + wetL * feedback);
        ringR_[static_cast<std::size_t>(writePos_)] = std::tanh(ringR_[static_cast<std::size_t>(writePos_)] + wetR * feedback);
        writePos_ = (writePos_ + 1) % bufferSize_;

        outputs[0].data[0][i] = sanitize(inL * (1.0f - mix_) + wetL * mix_);
        outputs[1].data[0][i] = sanitize(inR * (1.0f - mix_) + wetR * mix_);
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void ResonatorModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    core_.prepare(sampleRate);
}

void ResonatorModule::reset() noexcept
{
    core_.reset();
}

void ResonatorModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::resonator_mix: core_.setParameter(0, v); break;
        case spec::ParamId::resonator_frequency: core_.setParameter(1, v); break;
        case spec::ParamId::resonator_resonance: core_.setParameter(2, v); break;
        case spec::ParamId::resonator_damping: core_.setParameter(3, v); break;
        case spec::ParamId::resonator_mode: core_.setParameter(4, v); break;
        default: break;
    }
}

void ResonatorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    core_.process(inputs ? inputs[0].data[0] : nullptr,
                  inputs ? inputs[1].data[0] : nullptr,
                  outputs[0].data[0],
                  outputs[1].data[0],
                  static_cast<int>(n));
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void ShimmerDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    core_.prepare(sampleRate);
}

void ShimmerDelayModule::reset() noexcept
{
    core_.reset();
}

void ShimmerDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::shimmer_delay_mix: core_.setParameter(0, v); break;
        case spec::ParamId::shimmer_delay_time_norm: core_.setParameter(1, v); break;
        case spec::ParamId::shimmer_delay_feedback: core_.setParameter(2, v); break;
        case spec::ParamId::shimmer_delay_pitch_norm: core_.setParameter(3, v); break;
        case spec::ParamId::shimmer_delay_reverb_mix: core_.setParameter(4, v); break;
        default: break;
    }
}

void ShimmerDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    core_.process(inputs ? inputs[0].data[0] : nullptr,
                  inputs ? inputs[1].data[0] : nullptr,
                  outputs[0].data[0],
                  outputs[1].data[0],
                  static_cast<int>(n));
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void SolinaEnsembleModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    core_.prepare(sampleRate);
}

void SolinaEnsembleModule::reset() noexcept
{
    core_.reset();
}

void SolinaEnsembleModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::solina_ensemble_rate: core_.setRateNorm(value); break;
        case spec::ParamId::solina_ensemble_depth: core_.setDepthNorm(value); break;
        case spec::ParamId::solina_ensemble_feedback: core_.setFeedbackNorm(value); break;
        case spec::ParamId::solina_ensemble_spread: core_.setSpreadNorm(value); break;
        case spec::ParamId::solina_ensemble_mix: core_.setMixNorm(value); break;
        case spec::ParamId::solina_ensemble_mode:
            core_.setMode(value >= 0.5f ? abd::dsp::DspSolinaEnsemble::Mode::DualLFO
                                        : abd::dsp::DspSolinaEnsemble::Mode::Standard);
            break;
        default: break;
    }
}

void SolinaEnsembleModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        float left = inputs ? sanitize(inputs[0].data[0][i]) : 0.0f;
        float right = inputs ? sanitize(inputs[1].data[0][i]) : 0.0f;
        core_.processSample(left, right);
        outputs[0].data[0][i] = sanitize(left);
        outputs[1].data[0][i] = sanitize(right);
        outputs[2].data[0][i] = outputs[0].data[0][i];
        outputs[3].data[0][i] = outputs[1].data[0][i];
    }
}

void VocoderModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    core_.prepare(sampleRate);
    core_.setAttackRelease(attackSec_, releaseSec_);
    core_.setLogFrequencies(minHz_, maxHz_);
}

void VocoderModule::reset() noexcept
{
    core_.reset();
}

void VocoderModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vocoder_band_count:
            core_.setBandCount(static_cast<int>(std::lround(std::clamp(value, 4.0f, 32.0f))));
            break;
        case spec::ParamId::vocoder_formant_shift:
            core_.setFormantShiftNorm(std::clamp(value, 0.0f, 1.0f));
            break;
        case spec::ParamId::vocoder_attack_sec:
            attackSec_ = std::clamp(value, 0.001f, 1.0f);
            core_.setAttackRelease(attackSec_, releaseSec_);
            break;
        case spec::ParamId::vocoder_release_sec:
            releaseSec_ = std::clamp(value, 0.001f, 1.0f);
            core_.setAttackRelease(attackSec_, releaseSec_);
            break;
        case spec::ParamId::vocoder_min_hz:
            minHz_ = std::clamp(value, 50.0f, 2000.0f);
            core_.setLogFrequencies(minHz_, maxHz_);
            break;
        case spec::ParamId::vocoder_max_hz:
            maxHz_ = std::clamp(value, 2000.0f, 15000.0f);
            core_.setLogFrequencies(minHz_, maxHz_);
            break;
        case spec::ParamId::vocoder_use_internal:
            core_.setUseInternalModulator(value >= 0.5f);
            break;
        default: break;
    }
}

void VocoderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    float silence[kSubBlockSize]{};
    const float* carrierL = inputs ? inputs[0].data[0] : silence;
    const float* carrierR = inputs ? inputs[1].data[0] : silence;
    const float* modL = inputs ? inputs[2].data[0] : silence;
    const float* modR = inputs ? inputs[3].data[0] : silence;

    core_.process(carrierL, carrierR, modL, modR,
                  outputs[0].data[0], outputs[1].data[0],
                  static_cast<int>(n));
}

void DriftHubModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    const double exponent = -1.0 / (0.05 * sampleRate_);
    slewCoeff_ = std::clamp(static_cast<float>(1.0 - std::exp(exponent)), 0.0001f, 1.0f);
    reset();
}

void DriftHubModule::reset() noexcept
{
    static constexpr float offsets[kOutputs] = {0.0f, 0.13f, 0.27f, 0.41f, 0.58f};
    rngState_ = 1u;
    for (int i = 0; i < kOutputs; ++i)
    {
        phase_[static_cast<std::size_t>(i)] = offsets[i];
        target_[static_cast<std::size_t>(i)] = 0.0f;
        value_[static_cast<std::size_t>(i)] = 0.0f;
    }
}

void DriftHubModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::drift_hub_voice_drift) voiceDrift_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::drift_hub_param_drift) paramDrift_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::drift_hub_drift_rate) driftRate_ = std::clamp(value, 0.0f, 1.0f);
}

float DriftHubModule::nextRandom() noexcept
{
    rngState_ = rngState_ * 1664525u + 1013904223u;
    return -1.0f + 2.0f * (static_cast<float>(rngState_ & 0x7FFFFFFFu) / 2147483647.0f);
}

void DriftHubModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int out = 0; out < kOutputs; ++out)
        outputs[out].activeChannels = 1;

    const float controlHz = 0.01f + driftRate_ * 9.99f;
    const float phaseInc = controlHz / static_cast<float>(sampleRate_);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        for (int out = 0; out < kOutputs; ++out)
        {
            const std::size_t index = static_cast<std::size_t>(out);
            phase_[index] += phaseInc;
            if (phase_[index] >= 1.0f)
            {
                phase_[index] -= 1.0f;
                target_[index] = nextRandom();
            }
            value_[index] += slewCoeff_ * (target_[index] - value_[index]);
        }

        outputs[0].data[0][i] = sanitize(value_[0] * voiceDrift_ * 0.5f);
        outputs[1].data[0][i] = sanitize(value_[1] * voiceDrift_ * 0.5f);
        outputs[2].data[0][i] = sanitize(value_[2] * paramDrift_ * 0.2f);
        outputs[3].data[0][i] = sanitize(value_[3] * paramDrift_ * 0.2f);
        outputs[4].data[0][i] = sanitize(value_[4] * paramDrift_ * 0.2f);
    }
}

} // namespace abd::axmod::dsp
