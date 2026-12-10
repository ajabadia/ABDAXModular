// Wave 33: Mutable Instruments desktop-only ports.
//
// Portions of this file are adapted from eurorack-master by Emilie Gillet
// (Mutable Instruments), distributed under the MIT licence. Copyright 2014-2018
// Emilie Gillet. The implementation uses original fixed-state DSP where a
// particular firmware variant is not vendored; no GPL v3 tables are copied.
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in
// all copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
// FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
// IN THE SOFTWARE.

#include "Modules/Wave33MutableModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace abd::axmod::dsp {

namespace {

inline constexpr float kPi = 3.14159265358979323846f;
inline constexpr int kStageTypes = 3;

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

float clean(float value) noexcept
{
    return PortBus::sanitizeSample(value);
}

float clamp01(float value) noexcept
{
    return std::clamp(value, 0.0f, 1.0f);
}

float clampSigned(float value, float limit = 1.0f) noexcept
{
    return std::clamp(value, -limit, limit);
}

float safeOutput(float value, float limit = 1.0f) noexcept
{
    return std::isfinite(value) ? clampSigned(value, limit) : 0.0f;
}

float norm127(float value) noexcept
{
    return clamp01(value / 127.0f);
}

int choice(float value, int maxValue) noexcept
{
    if (!std::isfinite(value)) return 0;
    return std::clamp(static_cast<int>(std::lround(value)), 0, maxValue);
}

float generatedTarget(int segment) noexcept
{
    static constexpr float kTargets[6] = {1.0f, 0.35f, 0.65f, 0.1f, 0.8f, 0.45f};
    return kTargets[std::clamp(segment, 0, 5)];
}

} // namespace

void MiStagesModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void MiStagesModule::reset() noexcept
{
    voices_.fill(Voice{});
}

void MiStagesModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_stages_segments: segments_ = std::clamp(choice(v, kSegments - 1) + 1, 1, kSegments); break;
        case spec::ParamId::mi_stages_mode: mode_ = choice(v, 2); break;
        case spec::ParamId::mi_stages_shape: shape_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_stages_level: level_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_stages_time: time_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_stages_type_1: types_[0] = choice(v, kStageTypes - 1); break;
        case spec::ParamId::mi_stages_type_2: types_[1] = choice(v, kStageTypes - 1); break;
        case spec::ParamId::mi_stages_type_3: types_[2] = choice(v, kStageTypes - 1); break;
        case spec::ParamId::mi_stages_type_4: types_[3] = choice(v, kStageTypes - 1); break;
        case spec::ParamId::mi_stages_type_5: types_[4] = choice(v, kStageTypes - 1); break;
        case spec::ParamId::mi_stages_type_6: types_[5] = choice(v, kStageTypes - 1); break;
        default: break;
    }
}

float MiStagesModule::curve(float phase) const noexcept
{
    const float p = clamp01(phase);
    const float shape = norm127(shape_);
    const float exponent = std::exp2((shape - 0.5f) * 4.0f);
    return std::pow(p, exponent);
}

void MiStagesModule::beginSegment(Voice& voice, float generated) noexcept
{
    const int type = types_[std::clamp(voice.segment, 0, kSegments - 1)];
    voice.start = voice.value;
    voice.target = type == 1 ? generated : (type == 2 ? voice.start : generated);
    voice.phase = 0.0f;
    if (type == 1) voice.value = voice.target;
}

void MiStagesModule::finishSegment(Voice& voice, float) noexcept
{
    const int type = types_[std::clamp(voice.segment, 0, kSegments - 1)];
    voice.value = type == 2 ? voice.start : voice.target;
    voice.segment += 1;
    if (voice.segment >= activeSegments())
    {
        if (mode_ == 2)
        {
            voice.segment = 0;
            beginSegment(voice, generatedTarget(0));
        }
        else
        {
            voice.running = false;
        }
    }
    else
    {
        beginSegment(voice, generatedTarget(voice.segment));
    }
}

void MiStagesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, kSegments, channels);
    const float sampleRate = static_cast<float>(sampleRate_);
    const int segments = activeSegments();
    const float totalSeconds = 0.02f + norm127(time_) * 3.0f;
    const float segmentSamples = std::max(1.0f, sampleRate * totalSeconds / static_cast<float>(segments));
    const float outputLevel = norm127(level_) * 1.5f;

    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool gate = readInput(inputs, 0, voiceIndex, i) > 0.5f;
            const bool trig = readInput(inputs, 1, voiceIndex, i) > 0.5f;
            const bool gateRise = gate && voice.prevGate <= 0.5f;
            const bool trigRise = trig && voice.prevTrig <= 0.5f;
            voice.prevGate = readInput(inputs, 0, voiceIndex, i);
            voice.prevTrig = readInput(inputs, 1, voiceIndex, i);

            const bool restart = mode_ == 0 ? gateRise : (trigRise || gateRise);
            if (restart || (mode_ == 2 && !voice.running))
            {
                voice.segment = 0;
                beginSegment(voice, generatedTarget(0));
                voice.running = true;
            }
            if (mode_ == 0 && !gate)
            {
                voice.running = false;
                voice.phase = 0.0f;
            }

            if (voice.running)
            {
                const int type = types_[std::clamp(voice.segment, 0, kSegments - 1)];
                if (type == 1)
                {
                    voice.value = voice.target;
                }
                else if (type == 2)
                {
                    voice.value = voice.start;
                }
                else
                {
                    voice.value = voice.start + (voice.target - voice.start) * curve(voice.phase);
                }
                voice.phase += 1.0f;
                if (voice.phase >= segmentSamples) finishSegment(voice, 0.0f);
            }

            const float cv = clampSigned(readInput(inputs, 2, voiceIndex, i), 4.0f);
            const float levelIn = readInput(inputs, 3, voiceIndex, i);
            const float levelScale = std::clamp(outputLevel + clamp01(levelIn), 0.0f, 3.0f);
            const float shapedValue = clampSigned(voice.value + cv * 0.25f);
            for (int out = 0; out < kSegments; ++out)
            {
                const bool active = voice.running && voice.segment == out;
                outputs[out].data[voiceIndex][i] = safeOutput(active ? shapedValue * levelScale : 0.0f);
            }
        }
    }
}

void MiBladesModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f;
    reset();
}

void MiBladesModule::reset() noexcept
{
    voices_.fill(Voice{});
}

void MiBladesModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_blades_freq: freq_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_res: res_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_morph: morph_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_drive: drive_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_fold: fold_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_crossfade: crossfade_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_blades_mode: mode_ = choice(v, 2); break;
        default: break;
    }
}

float MiBladesModule::shape(float value) const noexcept
{
    const float drive = norm127(drive_);
    const float fold = norm127(fold_);
    float shaped = clampSigned(value, 4.0f) * (1.0f + drive * 4.0f);
    if (fold > 0.0f) shaped += fold * std::sin(shaped * (1.0f + fold * 3.0f));
    return std::tanh(shaped);
}

float MiBladesModule::filter(Svf& state, float input, float cutoffHz, float resonance, float morph) const noexcept
{
    const float cutoff = std::clamp(cutoffHz, 20.0f, std::min(20000.0f, sampleRate_ * 0.45f));
    const float ratio = std::clamp(cutoff / sampleRate_, 0.0001f, 0.45f);
    const float g = std::tan(kPi * ratio);
    const float k = std::clamp(2.0f - clamp01(resonance) * 1.9f, 0.05f, 2.0f);
    const float a1 = 1.0f / (1.0f + g * (g + k));
    const float a2 = g * a1;
    const float a3 = g * a2;
    const float v3 = clampSigned(input, 4.0f) - state.ic2;
    const float v1 = a1 * state.ic1 + a2 * v3;
    const float v2 = state.ic2 + a2 * state.ic1 + a3 * v3;
    state.ic1 = safeOutput(2.0f * v1 - state.ic1, 32.0f);
    state.ic2 = safeOutput(2.0f * v2 - state.ic2, 32.0f);
    const float hp = clampSigned(input, 4.0f) - k * v1 - v2;
    const float lp = v2;
    const float bp = v1;
    const float p = clamp01(morph);
    const float first = p < 0.5f ? 1.0f - p * 2.0f : 0.0f;
    const float middle = p < 0.5f ? p * 2.0f : 1.0f - (p - 0.5f) * 2.0f;
    const float last = p < 0.5f ? 0.0f : (p - 0.5f) * 2.0f;
    return safeOutput(lp * first + bp * middle + hp * last, 4.0f);
}

void MiBladesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 6);
    setOutputChannels(outputs, 2, channels);

    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in1 = clampSigned(readInput(inputs, 0, voiceIndex, i), 4.0f);
            const float in2 = clampSigned(readInput(inputs, 1, voiceIndex, i), 4.0f);
            const float vOct = clampSigned(readInput(inputs, 2, voiceIndex, i), 8.0f);
            const float freqCv = clampSigned(readInput(inputs, 3, voiceIndex, i), 8.0f);
            const float resCv = clampSigned(readInput(inputs, 4, voiceIndex, i), 4.0f);
            const float morphCv = clampSigned(readInput(inputs, 5, voiceIndex, i), 4.0f);
            const float knob = norm127(freq_);
            const float baseFreq = 20.0f * std::pow(1000.0f, knob);
            const float octaves = std::clamp(vOct + freqCv, -8.0f, 8.0f);
            const float cutoff = std::clamp(baseFreq * std::exp2(octaves), 20.0f, 20000.0f);
            const float resonance = clamp01(norm127(res_) + resCv * 0.25f);
            const float morph = clamp01(norm127(morph_) + morphCv * 0.25f);
            const float a = shape(in1);
            const float b = shape(in2);
            float y1 = 0.0f;
            float y2 = 0.0f;
            if (mode_ == 1)
            {
                y1 = filter(voice.filters[0], a, cutoff, resonance, morph);
                y2 = filter(voice.filters[1], b + y1 * 0.35f, cutoff * 1.01f, resonance, morph);
            }
            else if (mode_ == 2)
            {
                y1 = filter(voice.filters[0], a + b * 0.5f, cutoff, resonance, morph);
                y2 = filter(voice.filters[1], b + a * 0.5f, cutoff * 0.99f, resonance, morph);
            }
            else
            {
                y1 = filter(voice.filters[0], a, cutoff, resonance, morph);
                y2 = filter(voice.filters[1], b, cutoff * 1.01f, resonance, morph);
            }
            const float crossfade = norm127(crossfade_);
            const float out1 = y1 * (1.0f - crossfade) + y2 * crossfade;
            const float out2 = y2 * (1.0f - crossfade) + y1 * crossfade;
            outputs[0].data[voiceIndex][i] = safeOutput(out1, 4.0f);
            outputs[1].data[voiceIndex][i] = safeOutput(out2, 4.0f);
        }
    }
}

void MiStreamsModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f;
    reset();
}

void MiStreamsModule::reset() noexcept
{
    voices_.fill(Voice{});
}

void MiStreamsModule::setParam(spec::ParamId param, float value) noexcept
{
    const float v = clean(value);
    switch (param)
    {
        case spec::ParamId::mi_streams_mode: mode_ = choice(v, 3); break;
        case spec::ParamId::mi_streams_shape: shape_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_streams_mod: mod_ = std::clamp(v, 0.0f, 127.0f); break;
        case spec::ParamId::mi_streams_level: level_ = std::clamp(v, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiStreamsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 2, channels);
    const float shape = norm127(shape_);
    const float mod = norm127(mod_);
    const float levelScale = norm127(level_) * 2.0f;

    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex)
    {
        Voice& voice = voices_[voiceIndex];
        for (int channel = 0; channel < 2; ++channel)
        {
            Channel& ch = voice.channels[channel];
            const auto inPort = static_cast<std::uint16_t>(channel);
            const auto excitePort = static_cast<std::uint16_t>(channel + 2);
            for (std::uint32_t i = 0; i < n; ++i)
            {
                const float in = clampSigned(readInput(inputs, inPort, voiceIndex, i), 4.0f);
                const float excite = clampSigned(readInput(inputs, excitePort, voiceIndex, i), 4.0f);
                const float target = clamp01(std::fabs(excite));
                float attack = 0.001f + shape * 0.03f;
                float release = 0.01f + (1.0f - shape) * 0.45f;
                if (mode_ == 1)
                {
                    attack = 0.002f + (1.0f - shape) * 0.08f;
                    release = 0.02f + shape * 0.25f;
                }
                else if (mode_ == 2)
                {
                    attack = 0.0005f + (1.0f - shape) * 0.02f;
                    release = 0.01f + shape * 0.4f;
                }
                else if (mode_ == 3)
                {
                    attack = 0.001f + (1.0f - shape) * 0.02f;
                    release = 0.02f + shape * 0.35f;
                }
                const float tau = target > ch.envelope ? attack : release;
                const float coeff = 1.0f - std::exp(-1.0f / std::max(1.0f, sampleRate_ * tau));
                ch.envelope = std::clamp(ch.envelope + coeff * (target - ch.envelope), 0.0f, 1.0f);
                if (!std::isfinite(ch.envelope)) ch.envelope = 0.0f;

                float out = in;
                if (mode_ == 1)
                {
                    const float cutoff = 50.0f + 10000.0f * ch.envelope * mod;
                    const float lpCoeff = 1.0f - std::exp(-kPi * 2.0f * std::clamp(cutoff, 20.0f, 18000.0f) / sampleRate_);
                    ch.lp += lpCoeff * (in - ch.lp);
                    if (!std::isfinite(ch.lp)) ch.lp = 0.0f;
                    out = ch.lp * (1.0f - mod + mod * ch.envelope);
                }
                else if (mode_ == 2)
                {
                    const float amp = std::clamp(1.0f - mod + mod * (1.0f + ch.envelope), 0.0f, 3.0f);
                    out = in * amp;
                }
                else if (mode_ == 3)
                {
                    const float threshold = 1.0f - mod * 0.9f;
                    const float ratio = 1.0f + mod * 8.0f;
                    const float over = std::max(0.0f, ch.envelope - threshold);
                    const float reduction = 1.0f / (1.0f + over * ratio);
                    out = in * reduction * (1.0f + mod * 0.5f);
                }
                else
                {
                    out = in * (1.0f + mod * (ch.envelope - 1.0f));
                }
                outputs[channel].data[voiceIndex][i] = safeOutput(out * levelScale, 4.0f);
            }
        }
    }
}

} // namespace abd::axmod::dsp
