#include "Modules/Wave14Modules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <array>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float clamp01(float value) noexcept
{
    return std::clamp(value, 0.0f, 1.0f);
}

float noteToHz(float vOct, float semitones, float cents) noexcept
{
    const double note = 60.0 + static_cast<double>(semitones)
                        + static_cast<double>(cents) / 100.0
                        + static_cast<double>(vOct) * 12.0;
    return static_cast<float>(440.0 * std::exp2((note - 69.0) / 12.0));
}

int modSeqStepIndex(spec::ParamId param) noexcept
{
    switch (param)
    {
        case spec::ParamId::mod_seq_16_step1: return 0;
        case spec::ParamId::mod_seq_16_step2: return 1;
        case spec::ParamId::mod_seq_16_step3: return 2;
        case spec::ParamId::mod_seq_16_step4: return 3;
        case spec::ParamId::mod_seq_16_step5: return 4;
        case spec::ParamId::mod_seq_16_step6: return 5;
        case spec::ParamId::mod_seq_16_step7: return 6;
        case spec::ParamId::mod_seq_16_step8: return 7;
        case spec::ParamId::mod_seq_16_step9: return 8;
        case spec::ParamId::mod_seq_16_step10: return 9;
        case spec::ParamId::mod_seq_16_step11: return 10;
        case spec::ParamId::mod_seq_16_step12: return 11;
        case spec::ParamId::mod_seq_16_step13: return 12;
        case spec::ParamId::mod_seq_16_step14: return 13;
        case spec::ParamId::mod_seq_16_step15: return 14;
        case spec::ParamId::mod_seq_16_step16: return 15;
        default: return -1;
    }
}

} // namespace

// ---------------------------------------------------------------- VoxWave ---

void VoxOscModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (auto& osc : oscs_)
    {
        osc.prepare(sampleRate);
        osc.setVowel(vowel_);
        osc.setFormantShift(formant_);
    }
    reset();
}

void VoxOscModule::reset() noexcept
{
    for (auto& osc : oscs_)
        osc.reset();
}

void VoxOscModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vox_osc_vowel:
            vowel_ = clamp01(value);
            for (auto& osc : oscs_) osc.setVowel(vowel_);
            break;
        case spec::ParamId::vox_osc_formant:
            formant_ = clamp01(value);
            for (auto& osc : oscs_) osc.setFormantShift(formant_);
            break;
        case spec::ParamId::vox_osc_fine:
            fine_ = std::clamp(value, -100.0f, 100.0f);
            break;
        default:
            break;
    }
}

void VoxOscModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;
    PortBus silence{};
    const PortBus* in = (inputs != nullptr) ? inputs : &silence;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& osc = oscs_[voice];
        float* out = outputs[0].data[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitch = readVoiceSample(in[0], voice, i);
            const float vowelCv = readVoiceSample(in[1], voice, i);
            const float formantCv = readVoiceSample(in[2], voice, i);
            osc.setFrequency(noteToHz(pitch, 0.0f, fine_));
            osc.setVowel(clamp01(vowel_ + vowelCv));
            osc.setFormantShift(clamp01(formant_ + formantCv));
            out[i] = osc.processSample();
        }
    }
}

// ------------------------------------------------------------------ DWGS ---

void DwgsOscModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (auto& osc : oscs_)
    {
        osc.prepare(sampleRate);
        osc.setWaveIndex(wave_);
    }
    reset();
}

void DwgsOscModule::reset() noexcept
{
    for (auto& osc : oscs_)
        osc.reset();
}

void DwgsOscModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::dwgs_osc_wave:
            wave_ = std::clamp(static_cast<int>(std::lround(value)), 0, 63);
            for (auto& osc : oscs_) osc.setWaveIndex(wave_);
            break;
        case spec::ParamId::dwgs_osc_coarse:
            coarse_ = std::clamp(value, -24.0f, 24.0f);
            break;
        case spec::ParamId::dwgs_osc_fine:
            fine_ = std::clamp(value, -100.0f, 100.0f);
            break;
        default:
            break;
    }
}

void DwgsOscModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    PortBus silence{};
    const PortBus* in = (inputs != nullptr) ? inputs : &silence;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& osc = oscs_[voice];
        float* out = outputs[0].data[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitch = readVoiceSample(in[0], voice, i);
            const float waveCv = readVoiceSample(in[1], voice, i);
            osc.setFrequency(noteToHz(pitch, coarse_, fine_));
            const int wave = std::clamp(
                wave_ + static_cast<int>(std::lround(waveCv * 63.0f)), 0, 63);
            osc.setWaveIndex(wave);
            out[i] = osc.processSample();
        }
    }
}

// ---------------------------------------------------------------- CZ env ---

void CzEnv8Module::applyStage(int index) noexcept
{
    for (auto& env : envs_)
        env.setStage(index, rates_[static_cast<std::size_t>(index)], levels_[static_cast<std::size_t>(index)]);
}

void CzEnv8Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (auto& env : envs_)
    {
        env.setSampleRate(sampleRate);
        env.setSustainPoint(sustainPoint_);
        env.setEndPoint(endPoint_);
        for (int i = 0; i < 8; ++i)
            env.setStage(i, rates_[static_cast<std::size_t>(i)], levels_[static_cast<std::size_t>(i)]);
        env.reset();
    }
    gateHigh_.fill(false);
}

void CzEnv8Module::reset() noexcept
{
    for (auto& env : envs_)
        env.reset();
    gateHigh_.fill(false);
}

void CzEnv8Module::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::cz_env8_rate1: rates_[0] = clamp01(value); applyStage(0); break;
        case spec::ParamId::cz_env8_rate2: rates_[1] = clamp01(value); applyStage(1); break;
        case spec::ParamId::cz_env8_rate3: rates_[2] = clamp01(value); applyStage(2); break;
        case spec::ParamId::cz_env8_rate4: rates_[3] = clamp01(value); applyStage(3); break;
        case spec::ParamId::cz_env8_rate5: rates_[4] = clamp01(value); applyStage(4); break;
        case spec::ParamId::cz_env8_rate6: rates_[5] = clamp01(value); applyStage(5); break;
        case spec::ParamId::cz_env8_rate7: rates_[6] = clamp01(value); applyStage(6); break;
        case spec::ParamId::cz_env8_rate8: rates_[7] = clamp01(value); applyStage(7); break;
        case spec::ParamId::cz_env8_level1: levels_[0] = clamp01(value); applyStage(0); break;
        case spec::ParamId::cz_env8_level2: levels_[1] = clamp01(value); applyStage(1); break;
        case spec::ParamId::cz_env8_level3: levels_[2] = clamp01(value); applyStage(2); break;
        case spec::ParamId::cz_env8_level4: levels_[3] = clamp01(value); applyStage(3); break;
        case spec::ParamId::cz_env8_level5: levels_[4] = clamp01(value); applyStage(4); break;
        case spec::ParamId::cz_env8_level6: levels_[5] = clamp01(value); applyStage(5); break;
        case spec::ParamId::cz_env8_level7: levels_[6] = clamp01(value); applyStage(6); break;
        case spec::ParamId::cz_env8_level8: levels_[7] = clamp01(value); applyStage(7); break;
        case spec::ParamId::cz_env8_sustain:
            sustainPoint_ = std::clamp(static_cast<int>(std::lround(value)), -1, 7);
            for (auto& env : envs_) env.setSustainPoint(sustainPoint_);
            break;
        case spec::ParamId::cz_env8_end:
            endPoint_ = std::clamp(static_cast<int>(std::lround(value)), 1, 7);
            for (auto& env : envs_) env.setEndPoint(endPoint_);
            break;
        default:
            break;
    }
}

void CzEnv8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    PortBus silence{};
    const PortBus* in = (inputs != nullptr) ? inputs : &silence;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& env = envs_[voice];
        float* out = outputs[0].data[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool gate = readVoiceSample(in[0], voice, i) > 0.5f;
            const bool retrig = readVoiceSample(in[1], voice, i) > 0.5f;
            if (gate && !gateHigh_[voice]) env.noteOn();
            else if (!gate && gateHigh_[voice]) env.noteOff();
            else if (retrig && !gateHigh_[voice]) env.noteOn();
            gateHigh_[voice] = gate;
            out[i] = env.processSample();
        }
    }
}

// ------------------------------------------------------------ Mod seq 16 ---

void ModSeq16Module::applyMode() noexcept
{
    auto& track = seq_.getTrack(0);
    track.length = length_;
    track.mode = static_cast<abd::synth::ModSeqMode>(std::clamp(mode_, 0, 3));
    track.motion = (motion_ == 0) ? abd::synth::ModSeqMotion::Step : abd::synth::ModSeqMotion::Smooth;
    track.steps = steps_;
}

void ModSeq16Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    seq_.prepare(sampleRate);
    seq_.setSyncResolution(rate_);
    seq_.setEnabled(true);
    applyMode();
    seq_.reset();
    resetHigh_ = false;
}

void ModSeq16Module::reset() noexcept
{
    seq_.triggerKeySync(0, 1);
    resetHigh_ = false;
}

void ModSeq16Module::setParam(spec::ParamId param, float value) noexcept
{
    const int step = modSeqStepIndex(param);
    if (step >= 0)
    {
        steps_[static_cast<std::size_t>(step)] = clamp01(value);
        seq_.getTrack(0).steps[static_cast<std::size_t>(step)] = steps_[static_cast<std::size_t>(step)];
        return;
    }

    switch (param)
    {
        case spec::ParamId::mod_seq_16_length:
            length_ = std::clamp(static_cast<int>(std::lround(value)), 1, 16);
            applyMode();
            break;
        case spec::ParamId::mod_seq_16_mode:
            mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
            applyMode();
            break;
        case spec::ParamId::mod_seq_16_motion:
            motion_ = std::clamp(static_cast<int>(std::lround(value)), 0, 1);
            applyMode();
            break;
        case spec::ParamId::mod_seq_16_rate:
            rate_ = std::clamp(static_cast<int>(std::lround(value)), 0, 15);
            seq_.setSyncResolution(rate_);
            break;
        default:
            break;
    }
}

void ModSeq16Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    const bool resetHigh = (inputs != nullptr) && (readVoiceSample(inputs[0], 0, 0) > 0.5f);
    if (resetHigh && !resetHigh_)
        seq_.triggerKeySync(0, 1);
    resetHigh_ = resetHigh;

    seq_.setEnabled(true);
    seq_.setTempoBPM(static_cast<float>(ctx.bpm));
    seq_.advanceClock(static_cast<int>(n));

    const float cv = std::clamp(seq_.getTrackOutput(0), 0.0f, 1.0f);
    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float* out = outputs[0].data[voice];
        for (std::uint32_t i = 0; i < n; ++i)
            out[i] = cv;
    }
}

} // namespace abd::axmod::dsp
