#include "Modules/Wave27Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

constexpr float kPi = 3.14159265358979323846f;

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readIn(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

// 9 vowel formant triplets (F1, F2, F3 in Hz): A, E, I, O, U, Ae, Oe, Ue, Y
constexpr float kFormants[9][3] = {
    {730.0f, 1090.0f, 2440.0f},
    {530.0f, 1840.0f, 2480.0f},
    {270.0f, 2290.0f, 3010.0f},
    {570.0f,  840.0f, 2410.0f},
    {300.0f,  870.0f, 2240.0f},
    {660.0f, 1720.0f, 2410.0f},
    {400.0f, 1600.0f, 2300.0f},
    {310.0f, 1950.0f, 2200.0f},
    {260.0f, 2100.0f, 2800.0f},
};

constexpr float kBankFreqs[FilterBankModule::kBands] = {
    50.0f, 75.0f, 110.0f, 170.0f, 250.0f, 380.0f, 570.0f,
    850.0f, 1300.0f, 1900.0f, 2900.0f, 4200.0f, 6400.0f, 8300.0f
};

float svfBandpass(float x, float freqHz, float q, double sampleRate, float& ic1eq, float& ic2eq) noexcept
{
    const float sr = static_cast<float>(sampleRate > 1000.0 ? sampleRate : 48000.0);
    const float fc = std::clamp(freqHz, 20.0f, sr * 0.42f);
    const float g = std::tan(kPi * fc / sr);
    const float k = 1.0f / std::max(0.5f, q);
    const float a1 = 1.0f / (1.0f + g * (g + k));
    const float a2 = g * a1;
    const float a3 = g * a2;
    const float v3 = x - ic2eq;
    const float v1 = a1 * ic1eq + a2 * v3;
    const float v2 = ic2eq + a2 * ic1eq + a3 * v3;
    ic1eq = 2.0f * v1 - ic1eq;
    ic2eq = 2.0f * v2 - ic2eq;
    return v1;
}

} // namespace

// ── vocal_filter ─────────────────────────────────────────────────────────────

void VocalFilterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void VocalFilterModule::reset() noexcept
{
    for (auto& v : state_)
        for (auto& b : v) b = {};
}

void VocalFilterModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vocal_filter_vowel_l: vowelL_ = std::clamp(static_cast<int>(std::lround(value)), 0, 8); break;
        case spec::ParamId::vocal_filter_vowel_m: vowelM_ = std::clamp(static_cast<int>(std::lround(value)), 0, 8); break;
        case spec::ParamId::vocal_filter_vowel_r: vowelR_ = std::clamp(static_cast<int>(std::lround(value)), 0, 8); break;
        case spec::ParamId::vocal_filter_in_gain: inGain_ = std::clamp(value, 0.0f, 2.0f); break;
        case spec::ParamId::vocal_filter_vowel_sel: vowelSel_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::vocal_filter_vowel_mod: vowelMod_ = std::clamp(value, -1.0f, 1.0f); break;
        case spec::ParamId::vocal_filter_freq: freq_ = std::clamp(value, 0.25f, 4.0f); break;
        case spec::ParamId::vocal_filter_freq_mod: freqMod_ = std::clamp(value, -1.0f, 1.0f); break;
        case spec::ParamId::vocal_filter_resonance: reso_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void VocalFilterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;
    const float q = 2.0f + reso_ * 14.0f;

    for (std::uint32_t v = 0; v < voices; ++v)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float x = readIn(inputs, 0, v, i) * inGain_;
            const float sel = std::clamp(vowelSel_ + readIn(inputs, 1, v, i) * vowelMod_, 0.0f, 1.0f);
            const float fScale = std::clamp(freq_ * std::exp2(readIn(inputs, 2, v, i) * freqMod_ * 2.0f), 0.25f, 4.0f);

            const int idxA = sel < 0.5f ? vowelL_ : vowelM_;
            const int idxB = sel < 0.5f ? vowelM_ : vowelR_;
            const float t = sel < 0.5f ? (sel * 2.0f) : ((sel - 0.5f) * 2.0f);

            float sum = 0.0f;
            for (int b = 0; b < 3; ++b)
            {
                const float f = (kFormants[idxA][b] * (1.0f - t) + kFormants[idxB][b] * t) * fScale;
                const float w = (b == 0) ? 0.55f : (b == 1 ? 0.35f : 0.2f);
                sum += w * svfBandpass(x, f, q, sampleRate_, state_[v][b].ic1eq, state_[v][b].ic2eq);
            }
            outputs[0].data[v][i] = sum;
        }
    }
}

// ── pattern_gen ──────────────────────────────────────────────────────────────

void PatternGenModule::reset() noexcept
{
    for (std::uint32_t v = 0; v < kMaxPolyVoices; ++v)
    {
        lfsr_[v] = 0x5A3Cu ^ (v * 131u);
        stepCount_[v] = 0u;
        held_[v] = 0.0f;
        prevClock_[v] = false;
        prevReset_[v] = false;
    }
}

void PatternGenModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::pattern_gen_pattern: pattern_ = std::clamp(static_cast<int>(std::lround(value)), 0, 127); break;
        case spec::ParamId::pattern_gen_bank: bank_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3); break;
        case spec::ParamId::pattern_gen_low_delta: lowDelta_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::pattern_gen_step: step_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::pattern_gen_mono: mono_ = value >= 0.5f; break;
        default: break;
    }
}

void PatternGenModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;

    for (std::uint32_t v = 0; v < voices; ++v)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool clk = readIn(inputs, 0, v, i) > 0.5f;
            const bool rst = readIn(inputs, 1, v, i) > 0.5f;
            if (rst && !prevReset_[v])
            {
                stepCount_[v] = 0u;
                lfsr_[v] = static_cast<std::uint32_t>((pattern_ + 1) * 257 + bank_ * 17 + 1);
            }
            if (clk && !prevClock_[v])
            {
                const int bnk = std::clamp(bank_ + static_cast<int>(std::lround(readIn(inputs, 2, v, i) * 3.0f)), 0, 3);
                const std::uint32_t seed = static_cast<std::uint32_t>((pattern_ + 1) * 73 + bnk * 997 + (stepCount_[v] & 15u) * 37);
                lfsr_[v] = (lfsr_[v] * 1664525u + 1013904223u) ^ seed;
                const float rnd = static_cast<float>(lfsr_[v] & 0xFFFFu) / 65535.0f;
                if (rnd <= step_)
                {
                    const float val = static_cast<float>((lfsr_[v] >> 16) & 0xFFFFu) / 65535.0f;
                    const float target = mono_ ? val : (val * 2.0f - 1.0f);
                    held_[v] = held_[v] + (target - held_[v]) * (0.25f + 0.75f * lowDelta_);
                }
                ++stepCount_[v];
            }
            prevClock_[v] = clk;
            prevReset_[v] = rst;
            outputs[0].data[v][i] = held_[v];
        }
    }
}

// ── partial_gen ──────────────────────────────────────────────────────────────

void PartialGenModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::partial_gen_partials)
    {
        const float p = std::clamp(std::round(value), 1.0f, 32.0f);
        octaveOffset_ = std::log2(p);
    }
}

void PartialGenModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;

    for (std::uint32_t v = 0; v < voices; ++v)
        for (std::uint32_t i = 0; i < n; ++i)
            outputs[0].data[v][i] = readIn(inputs, 0, v, i) + octaveOffset_;
}

// ── filter_bank ──────────────────────────────────────────────────────────────

void FilterBankModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void FilterBankModule::reset() noexcept
{
    for (auto& v : state_)
        for (auto& b : v) b = {};
}

void FilterBankModule::setParam(spec::ParamId param, float value) noexcept
{
    const float g = std::clamp(value, 0.0f, 2.0f);
    switch (param)
    {
        case spec::ParamId::filter_bank_b50: gains_[0] = g; break;
        case spec::ParamId::filter_bank_b75: gains_[1] = g; break;
        case spec::ParamId::filter_bank_b110: gains_[2] = g; break;
        case spec::ParamId::filter_bank_b170: gains_[3] = g; break;
        case spec::ParamId::filter_bank_b250: gains_[4] = g; break;
        case spec::ParamId::filter_bank_b380: gains_[5] = g; break;
        case spec::ParamId::filter_bank_b570: gains_[6] = g; break;
        case spec::ParamId::filter_bank_b850: gains_[7] = g; break;
        case spec::ParamId::filter_bank_b1300: gains_[8] = g; break;
        case spec::ParamId::filter_bank_b1900: gains_[9] = g; break;
        case spec::ParamId::filter_bank_b2900: gains_[10] = g; break;
        case spec::ParamId::filter_bank_b4200: gains_[11] = g; break;
        case spec::ParamId::filter_bank_b6400: gains_[12] = g; break;
        case spec::ParamId::filter_bank_b8300: gains_[13] = g; break;
        case spec::ParamId::filter_bank_bypass: bypass_ = value >= 0.5f; break;
        default: break;
    }
}

void FilterBankModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;

    for (std::uint32_t v = 0; v < voices; ++v)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float x = readIn(inputs, 0, v, i);
            if (bypass_)
            {
                outputs[0].data[v][i] = x;
                continue;
            }
            float sum = 0.0f;
            for (int b = 0; b < kBands; ++b)
            {
                const float bp = svfBandpass(x, kBankFreqs[b], 4.0f, sampleRate_, state_[v][b].ic1eq, state_[v][b].ic2eq);
                sum += bp * gains_[b];
            }
            outputs[0].data[v][i] = sum * 0.35f;
        }
    }
}

// ── note_detect ──────────────────────────────────────────────────────────────

void NoteDetectModule::reset() noexcept
{
    prevMatch_.fill(false);
    lastVel_.fill(0.0f);
    relVel_.fill(0.0f);
}

void NoteDetectModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::note_detect_note)
        targetNote_ = std::clamp(static_cast<int>(std::lround(value)), 0, 127);
}

void NoteDetectModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;
    outputs[1].activeChannels = voices;
    outputs[2].activeChannels = voices;

    for (std::uint32_t v = 0; v < voices; ++v)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitch = readIn(inputs, 0, v, i);
            const bool gateIn = readIn(inputs, 1, v, i) > 0.5f;
            const float velIn = readIn(inputs, 2, v, i);
            const int midiNote = std::clamp(static_cast<int>(std::lround(60.0f + pitch * 12.0f)), 0, 127);
            const bool match = gateIn && (midiNote == targetNote_);
            if (match)
                lastVel_[v] = velIn > 0.0f ? velIn : 1.0f;
            else if (prevMatch_[v])
                relVel_[v] = lastVel_[v];

            prevMatch_[v] = match;
            outputs[0].data[v][i] = match ? 1.0f : 0.0f;
            outputs[1].data[v][i] = match ? lastVel_[v] : 0.0f;
            outputs[2].data[v][i] = relVel_[v];
        }
    }
}

// ── keyb_split ───────────────────────────────────────────────────────────────

void KeybSplitModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::keyb_split_lower)
        lower_ = std::clamp(static_cast<int>(std::lround(value)), 0, 127);
    else if (param == spec::ParamId::keyb_split_upper)
        upper_ = std::clamp(static_cast<int>(std::lround(value)), 0, 127);
}

void KeybSplitModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const auto n = blockSamples(ctx);
    const auto voices = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = voices;
    outputs[1].activeChannels = voices;
    outputs[2].activeChannels = voices;

    const int lo = std::min(lower_, upper_);
    const int hi = std::max(lower_, upper_);

    for (std::uint32_t v = 0; v < voices; ++v)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitch = readIn(inputs, 0, v, i);
            const float gate = readIn(inputs, 1, v, i);
            const float vel = readIn(inputs, 2, v, i);
            const int midiNote = std::clamp(static_cast<int>(std::lround(60.0f + pitch * 12.0f)), 0, 127);
            const bool inRange = midiNote >= lo && midiNote <= hi;

            outputs[0].data[v][i] = inRange ? pitch : 0.0f;
            outputs[1].data[v][i] = inRange ? gate : 0.0f;
            outputs[2].data[v][i] = inRange ? vel : 0.0f;
        }
    }
}

} // namespace abd::axmod::dsp
