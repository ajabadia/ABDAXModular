// Wave 34: Mutable Instruments-style desktop-only modules.
// Original MIT implementation. No eurorack-master GPL v3 sources or tables are used.
// Copyright notice retained for related adapted MIT DSP concepts: Copyright 2013-2018 Emilie Gillet.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED
// "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED.

#include "Modules/Wave34MutableModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace abd::axmod::dsp {

namespace {

inline constexpr float kPi = 3.14159265358979323846f;
inline constexpr float kTwoPi = 6.28318530717958647692f;
inline constexpr int kFrameChannels = 4;
inline constexpr int kNumKeyframes = 8;

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

float clean(float value) noexcept { return PortBus::sanitizeSample(value); }
float clamp01(float value) noexcept { return std::clamp(value, 0.0f, 1.0f); }
float clampSigned(float value, float limit = 1.0f) noexcept { return std::clamp(value, -limit, limit); }
float norm(float value) noexcept { return clamp01(value); }
float safeOutput(float value, float limit = 1.0f) noexcept { return std::isfinite(value) ? clampSigned(value, limit) : 0.0f; }
int choice(float value, int maxValue) noexcept { return std::isfinite(value) ? std::clamp(static_cast<int>(std::lround(value)), 0, maxValue) : 0; }
float secToCoeff(float seconds, float sampleRate) noexcept { return 1.0f - std::exp(-1.0f / std::max(1.0f, seconds * sampleRate)); }

std::uint32_t nextRandom(std::uint32_t& state) noexcept
{
    state = state * 1664525u + 1013904223u;
    return state;
}

float random01(std::uint32_t& state) noexcept { return static_cast<float>(nextRandom(state) >> 8) * (1.0f / 16777216.0f); }
float randomSigned(std::uint32_t& state) noexcept { return random01(state) * 2.0f - 1.0f; }

float quantizeSignedBits(float value, int bits) noexcept
{
    const float clamped = clampSigned(value); const float levels = static_cast<float>(1 << std::clamp(bits, 1, 24)); const float step = 2.0f / (levels - 1.0f);
    const float quantized = std::floor((clamped + 1.0f) / step + 0.5f); return clampSigned(-1.0f + std::clamp(quantized, 0.0f, levels - 1.0f) * step);
}

float quantizeSigned8(float value) noexcept { return quantizeSignedBits(value, 8); }

float pitchFrequency(float vOct, float coarseSemitones, float sampleRate) noexcept
{
    const float octaves = std::clamp(vOct + coarseSemitones / 12.0f, -4.0f, 5.0f); const float freq = 261.625565f * std::exp2(octaves);
    return std::clamp(freq, 20.0f, sampleRate * 0.24f);
}

// Synthesized keyframes; no external data. Four channels, eight waypoints.
constexpr float kKeyframeWaypoints[kNumKeyframes][kFrameChannels] = {
    {1.0f, 0.0f, 0.25f, 0.5f}, {0.75f, 0.25f, 0.5f, 0.25f}, {0.5f, 0.5f, 0.75f, 0.5f}, {0.25f, 0.75f, 1.0f, 0.25f},
    {0.0f, 1.0f, 0.75f, 0.5f}, {0.25f, 0.75f, 0.5f, 0.75f}, {0.5f, 0.5f, 0.25f, 1.0f}, {0.75f, 0.25f, 0.0f, 0.75f},
};

} // namespace

void MiElementsModule::prepare(double sampleRate, std::uint32_t) noexcept { sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f; reset(); }
void MiElementsModule::reset() noexcept { voices_.fill(Voice{}); for (std::uint32_t v = 0; v < kMaxPolyVoices; ++v) voices_[v].randomState = 0x9e3779b9u + v; }

void MiElementsModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_elements_coarse: coarse_ = std::clamp(v, -24.0f, 24.0f); break;
        case spec::ParamId::mi_elements_geometry: geometry_ = clamp01(v); break;
        case spec::ParamId::mi_elements_brightness: brightness_ = clamp01(v); break;
        case spec::ParamId::mi_elements_damping: damping_ = clamp01(v); break;
        case spec::ParamId::mi_elements_damp: damp_ = clamp01(v); break;
        case spec::ParamId::mi_elements_position: position_ = clamp01(v); break;
        case spec::ParamId::mi_elements_space: space_ = clamp01(v); break;
        case spec::ParamId::mi_elements_exciter: exciter_ = choice(v, 2); break;
        default: break;
    }
}

void MiElementsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx); const std::uint32_t channels = polyVoiceCount(inputs, 7); setOutputChannels(outputs, 2, channels);
    const float dt = 1.0f / sampleRate_; const float geometry = geometry_; const float brightness = brightness_; const float damping = damping_; const float position = position_; const float space = space_;
    const float stiffness = (geometry - 0.5f) * 1.4f; const float strikeDecay = std::exp(-dt / (0.003f + damp_ * 0.12f)); const float strikeLength = 0.001f + damp_ * 0.01f;
    const float kMode = std::clamp(1.85f - damping * 1.55f - brightness * 0.2f, 0.04f, 1.95f); const float inputScale = 0.025f + brightness * 0.045f;

    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float vOct = clampSigned(readInput(inputs, 0, voiceIndex, i), 8.0f); const bool gate = readInput(inputs, 1, voiceIndex, i) > 0.5f;
            const float blowIn = clampSigned(readInput(inputs, 2, voiceIndex, i), 4.0f); const float strikeIn = clampSigned(readInput(inputs, 3, voiceIndex, i), 4.0f);
            const float strength = clamp01(readInput(inputs, 4, voiceIndex, i)); const float fm = clampSigned(readInput(inputs, 5, voiceIndex, i), 4.0f); const bool rising = gate && !voice.prevGate; voice.prevGate = gate;
            if (rising) { voice.strike = 1.0f; voice.strikeNoise = randomSigned(voice.randomState); }
            voice.strike *= strikeDecay; const float strikeAgeDecay = voice.strike > 0.001f ? voice.strike : 0.0f;
            const float blowTarget = gate ? 0.25f + 0.75f * brightness + 0.25f * strength : 0.0f; voice.blow += secToCoeff(gate ? 0.004f + damp_ * 0.03f : 0.02f + damp_ * 0.08f, sampleRate_) * (blowTarget - voice.blow); voice.blow = clamp01(voice.blow);
            const float baseFreq = pitchFrequency(vOct + fm * 0.03f, coarse_, sampleRate_); voice.bowPhase += baseFreq * dt; voice.bowPhase -= std::floor(voice.bowPhase);
            const float saw = voice.bowPhase * 2.0f - 1.0f; const float bowFriction = clampSigned((saw + randomSigned(voice.randomState) * 0.15f) * (0.2f + 0.8f * damp_), 4.0f);
            const float blowNoise = randomSigned(voice.randomState); const float strikeNoise = voice.strikeNoise * strikeAgeDecay + randomSigned(voice.randomState) * strikeAgeDecay * 0.2f;
            const float strikeImpulse = voice.strike * voice.strikeNoise * strikeLength * sampleRate_ * 0.02f + strikeAgeDecay * 0.05f;
            float excitation = 0.0f;
            if (exciter_ == 0) excitation += bowFriction * voice.blow; else if (exciter_ == 1) excitation += (blowNoise * voice.blow + blowIn * 0.5f); else excitation += strikeImpulse;
            // The three exciters remain available; this selector chooses dominant character, external ins remain injected.
            excitation = excitation * 0.45f + bowFriction * voice.blow * 0.12f + blowNoise * voice.blow * 0.1f + strikeImpulse * 0.35f + blowIn + strikeIn + strikeNoise * 0.02f;
            excitation *= 0.12f + strength * 0.88f; excitation += fm * 0.05f;

            float centerSum = 0.0f; float sideSum = 0.0f; float harmonic = 1.0f; float stretchFactor = 1.0f; const float ampPosition = position; const float ampShift = geometry * 0.25f;
            for (int m = 0; m < kModes; ++m)
            {
                const float partialFreq = baseFreq * harmonic * stretchFactor; const float partialRatio = harmonic * stretchFactor;
                if (partialFreq < sampleRate_ * 0.49f)
                {
                    const float normalizedFreq = std::clamp(partialFreq / sampleRate_, 0.0001f, 0.48f); const float g = std::tan(kPi * normalizedFreq); const float a1 = 1.0f / (1.0f + g * (g + kMode)); const float a2 = g * a1; const float a3 = g * a2;
                    const float in = excitation * inputScale; Mode& mode = voice.modes[m]; const float v3 = in - mode.ic2; const float v1 = a1 * mode.ic1 + a2 * v3; const float v2 = mode.ic2 + a2 * mode.ic1 + a3 * v3;
                    mode.ic1 = safeOutput(2.0f * v1 - mode.ic1, 32.0f); mode.ic2 = safeOutput(2.0f * v2 - mode.ic2, 32.0f); const float bp = v1;
                    const float scale = (1.0f / std::sqrt(static_cast<float>(m + 1))) * (0.75f + 0.25f * brightness); const float angle = kTwoPi * partialRatio * ampPosition; const float auxAngle = kTwoPi * partialRatio * (ampPosition + ampShift);
                    const float centerAmp = std::cos(angle); const float sideAmp = std::cos(auxAngle); centerSum += bp * centerAmp * scale; sideSum += bp * sideAmp * scale * (1.0f + damping * 0.2f);
                }
                harmonic += 1.0f; if (stiffness < 0.0f) { stretchFactor *= 0.93f; } else { stretchFactor += stiffness * stretchFactor * 0.03f; stretchFactor *= 0.99f; } stretchFactor = std::clamp(stretchFactor, 0.1f, 8.0f);
            }

            const float dryL = safeOutput(centerSum - sideSum, 8.0f); const float dryR = safeOutput(centerSum + sideSum, 8.0f); const float reverbIn = (dryL + dryR) * 0.12f; const int rev = kReverbSize;
            const int r1 = (voice.reverbPos + rev - 509) % rev; const int r2 = (voice.reverbPos + rev - 1321) % rev; const int r3 = (voice.reverbPos + rev - 2741) % rev;
            const float tap1 = voice.reverb[r1]; const float tap2 = voice.reverb[r2]; const float tap3 = voice.reverb[r3]; const float feedback = (tap1 + tap2 - tap3) * 0.33f;
            voice.reverb[voice.reverbPos] = reverbIn + feedback * (0.2f + space * 0.45f); voice.reverb[voice.reverbPos] = safeOutput(voice.reverb[voice.reverbPos], 8.0f); voice.reverbPos = (voice.reverbPos + 1) % rev;
            voice.reverbLp += 0.15f * ((tap1 + tap2 + tap3) * 0.33f - voice.reverbLp); const float wetL = tap1 * 0.45f + voice.reverbLp * 0.35f + tap3 * 0.2f; const float wetR = tap2 * 0.45f + voice.reverbLp * 0.35f + tap1 * 0.2f;
            outputs[0].data[voiceIndex][i] = safeOutput((dryL * (1.0f - space * 0.5f) + wetL * space) * 0.45f); outputs[1].data[voiceIndex][i] = safeOutput((dryR * (1.0f - space * 0.5f) + wetR * space) * 0.45f);
        }
    }
}

void MiFramesModule::prepare(double sampleRate, std::uint32_t) noexcept { sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f; reset(); }
void MiFramesModule::reset() noexcept { voices_.fill(Voice{}); }

void MiFramesModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_frames_frame: frame_ = clamp01(v); break;
        case spec::ParamId::mi_frames_modulation: modulation_ = clamp01(v); break;
        case spec::ParamId::mi_frames_shift: shift_ = clamp01(v); break;
        case spec::ParamId::mi_frames_ch_1: channels_[0] = clamp01(v); break;
        case spec::ParamId::mi_frames_ch_2: channels_[1] = clamp01(v); break;
        case spec::ParamId::mi_frames_ch_3: channels_[2] = clamp01(v); break;
        case spec::ParamId::mi_frames_ch_4: channels_[3] = clamp01(v); break;
        default: break;
    }
}

void MiFramesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx); const std::uint32_t channels = polyVoiceCount(inputs, 5); setOutputChannels(outputs, 5, channels); const float dt = 1.0f / sampleRate_;
    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float frameCv = clampSigned(readInput(inputs, 4, voiceIndex, i), 4.0f); voice.phase += (0.03f + modulation_ * 1.5f) * dt; voice.phase -= std::floor(voice.phase);
            const float lfo = std::sin(kTwoPi * voice.phase); const float pos = clamp01(frame_ + frameCv * 0.25f + modulation_ * 0.35f * lfo + shift_ * 0.25f); const float scaled = pos * (kNumKeyframes - 1); const int a = std::clamp(static_cast<int>(std::floor(scaled)), 0, kNumKeyframes - 1); const int b = std::min(a + 1, kNumKeyframes - 1); const float blend = scaled - static_cast<float>(a);
            float sum = 0.0f;
            for (int ch = 0; ch < kFrameChannels; ++ch)
            {
                const float key = kKeyframeWaypoints[a][ch] + (kKeyframeWaypoints[b][ch] - kKeyframeWaypoints[a][ch]) * blend; const float in = clampSigned(readInput(inputs, static_cast<std::uint16_t>(ch), voiceIndex, i), 4.0f); const float trim = channels_[ch]; const float shiftedKey = kKeyframeWaypoints[(a + 1 + ch) % kNumKeyframes][ch]; const float keyOut = key + shift_ * 0.25f * shiftedKey;
                const float out = trim * (in * keyOut + keyOut * 0.25f); outputs[ch].data[voiceIndex][i] = safeOutput(out, 4.0f); sum += outputs[ch].data[voiceIndex][i];
            }
            outputs[4].data[voiceIndex][i] = safeOutput(sum * 0.25f, 4.0f);
        }
    }
}

void MiEdgesModule::prepare(double sampleRate, std::uint32_t) noexcept { sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f; reset(); }
void MiEdgesModule::reset() noexcept
{
    voices_.fill(Voice{}); for (auto& voice : voices_) for (auto& chip : voice.chip) { chip.pw = 0.5f; chip.lfsr = 1u; }
}

void MiEdgesModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_edges_pw_1: pw1_ = clamp01(v); break;
        case spec::ParamId::mi_edges_pw_2: pw2_ = clamp01(v); break;
        case spec::ParamId::mi_edges_tri_bits: triBits_ = std::clamp(v, 1.0f, 4.0f); break;
        case spec::ParamId::mi_edges_lfsr_mode: lfsrMode_ = clamp01(v); break;
        case spec::ParamId::mi_edges_level_1: levels_[0] = clamp01(v); break;
        case spec::ParamId::mi_edges_level_2: levels_[1] = clamp01(v); break;
        case spec::ParamId::mi_edges_level_3: levels_[2] = clamp01(v); break;
        case spec::ParamId::mi_edges_level_4: levels_[3] = clamp01(v); break;
        default: break;
    }
}

void MiEdgesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx); const std::uint32_t channels = polyVoiceCount(inputs, 4); setOutputChannels(outputs, 2, channels);
    const float dt = 1.0f / sampleRate_; const int triBits = std::clamp(static_cast<int>(std::lround(triBits_)), 1, 4); const bool shortPeriod15 = lfsrMode_ < 0.5f;

    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            float mixed = 0.0f; float individualSum = 0.0f; const float rootPitch = readInput(inputs, 0, voiceIndex, i);
            for (int chipIndex = 0; chipIndex < kChiptuneVoices; ++chipIndex)
            {
                Chiptune& chip = voice.chip[chipIndex]; const auto port = static_cast<std::uint16_t>(chipIndex); const bool connected = inputs != nullptr && inputs[port].activeChannels > 0;
                float pitch = rootPitch; if (chipIndex > 0) pitch = connected ? readInput(inputs, port, voiceIndex, i) : rootPitch; pitch = clampSigned(pitch, 8.0f);
                chip.pw = chipIndex == 0 ? pw1_ : (chipIndex == 1 ? pw2_ : 0.5f); const float freq = pitchFrequency(pitch, 0.0f, sampleRate_); const float phaseInc = freq * dt; const bool phaseWrapped = chip.phase + phaseInc >= 1.0f;
                chip.phase += phaseInc; chip.phase -= std::floor(chip.phase); float value = 0.0f;
                if (chipIndex == 0 || chipIndex == 1) value = chip.phase < chip.pw ? 1.0f : -1.0f;
                else if (chipIndex == 2)
                {
                    const float tri = chip.phase < 0.5f ? chip.phase * 4.0f - 1.0f : 3.0f - chip.phase * 4.0f; value = quantizeSignedBits(tri, triBits); // quantized triangle; tri_bits 1..4
                }
                else if (phaseWrapped) // short-period LFSR noise; no generated tables
                {
                    if (shortPeriod15)
                    {
                        const std::uint32_t bit = (chip.lfsr ^ (chip.lfsr >> 1)) & 1u; chip.lfsr = ((chip.lfsr >> 1) | (bit << 3)) & 0xFu; if (chip.lfsr == 0) chip.lfsr = 1u;
                    }
                    else
                    {
                        const std::uint32_t bit = (chip.lfsr ^ (chip.lfsr >> 3) ^ (chip.lfsr >> 4) ^ (chip.lfsr >> 5)) & 1u; chip.lfsr = ((chip.lfsr >> 1) | (bit << 7)) & 0xFFu; if (chip.lfsr == 0) chip.lfsr = 1u;
                    }
                }
                if (chipIndex == 3) value = (chip.lfsr & 1u) ? 1.0f : -1.0f;
                value = quantizeSigned8(value); const float out = clampSigned(value * levels_[chipIndex], 1.0f); mixed += out * 0.25f; individualSum += out;
            }
            outputs[0].data[voiceIndex][i] = safeOutput(mixed); outputs[1].data[voiceIndex][i] = safeOutput(individualSum * 0.25f + mixed * 0.5f);
        }
    }
}


void MiPeaksModule::prepare(double sampleRate, std::uint32_t) noexcept { sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f; reset(); }
void MiPeaksModule::reset() noexcept { voices_.fill(Voice{}); }

void MiPeaksModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_peaks_mode: mode_ = choice(v, 3); break;
        case spec::ParamId::mi_peaks_p1_a: p1a_ = clamp01(v); break;
        case spec::ParamId::mi_peaks_p1_b: p1b_ = clamp01(v); break;
        case spec::ParamId::mi_peaks_p2_a: p2a_ = clamp01(v); break;
        case spec::ParamId::mi_peaks_p2_b: p2b_ = clamp01(v); break;
        default: break;
    }
}

void MiPeaksModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx); const std::uint32_t channels = polyVoiceCount(inputs, 2); setOutputChannels(outputs, 2, channels); const float dt = 1.0f / sampleRate_;
    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (int outIndex = 0; outIndex < 2; ++outIndex)
        {
            Processor& proc = voice.procs[outIndex]; const float pA = outIndex == 0 ? p1a_ : p2a_; const float pB = outIndex == 0 ? p1b_ : p2b_; const auto trigPort = static_cast<std::uint16_t>(outIndex);
            for (std::uint32_t i = 0; i < n; ++i)
            {
                const bool trig = readInput(inputs, trigPort, voiceIndex, i) > 0.5f; const bool rising = trig && !proc.prevTrig; proc.prevTrig = trig; float out = 0.0f;
                if (mode_ == 1 || mode_ == 2) // LFO / Tap LFO
                {
                    const float rateHz = mode_ == 2 ? (0.1f + pA * 20.0f) : (0.03f + pA * 30.0f); proc.phase += rateHz * dt; proc.phase -= std::floor(proc.phase); if (mode_ == 2 && rising) proc.phase = 0.0f;
                    const float shape = clamp01(pB); const float sine = std::sin(kTwoPi * proc.phase); const float square = proc.phase < 0.5f ? 1.0f : -1.0f; const float saw = proc.phase * 2.0f - 1.0f; const float tri = proc.phase < 0.5f ? proc.phase * 4.0f - 1.0f : 3.0f - proc.phase * 4.0f;
                    out = sine * (1.0f - shape) + square * shape * 0.35f + saw * shape * 0.25f + tri * shape * 0.25f;
                }
                else if (mode_ == 3) // Drum
                {
                    if (rising) { proc.drumEnv = 1.0f; proc.drumPhase = 0.0f; } proc.drumEnv *= std::exp(-dt / (0.03f + pB * 0.35f)); const float startFreq = 60.0f + pA * 240.0f; const float endFreq = startFreq * 0.35f; const float freq = endFreq + (startFreq - endFreq) * proc.drumEnv; proc.drumPhase += freq * dt; proc.drumPhase -= std::floor(proc.drumPhase); out = clampSigned(std::sin(kTwoPi * proc.drumPhase) * proc.drumEnv + (1.0f - proc.drumEnv) * 0.0f, 1.0f);
                }
                else // Envelope
                {
                    const float target = trig ? 1.0f : 0.0f; const float attack = 0.001f + pA * 1.0f; const float release = 0.002f + pB * 2.0f; proc.env += secToCoeff(target > proc.env ? attack : release, sampleRate_) * (target - proc.env); proc.env = clamp01(proc.env); out = proc.env;
                }
                outputs[outIndex].data[voiceIndex][i] = safeOutput(out);
            }
        }
    }
}

} // namespace abd::axmod::dsp
