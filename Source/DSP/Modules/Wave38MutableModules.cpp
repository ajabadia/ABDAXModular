#include "Modules/Wave38MutableModules.h"
#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {
namespace {
inline std::uint32_t blockSamples(const ProcessContext& ctx) noexcept { return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize)); }
inline float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept { if (inputs == nullptr) return 0.0f; return readVoiceSample(inputs[port], voice, sample); }
inline float clamp01(float v) noexcept { return std::clamp(v, 0.0f, 1.0f); }
inline float clampSigned(float v, float lim = 1.0f) noexcept { return std::clamp(v, -lim, lim); }
inline std::uint32_t nextRand(std::uint32_t& s) noexcept { s = s * 1664525u + 1013904223u; return s; }
inline float rand01(std::uint32_t& s) noexcept { return static_cast<float>(nextRand(s) >> 8) * (1.0f / 16777216.0f); }
inline float readBuf(const std::array<float, 16384>& b, float pos) noexcept {
    const std::uint32_t size = 16384;
    float p = std::fmod(pos, static_cast<float>(size)); if (p < 0.0f) p += static_cast<float>(size);
    const std::uint32_t i0 = static_cast<std::uint32_t>(p) & (size - 1); const std::uint32_t i1 = (i0 + 1) & (size - 1);
    const float f = p - std::floor(p); return b[i0] + (b[i1] - b[i0]) * f;
}
} // namespace

void MiBeadsModule::prepare(double sampleRate, std::uint32_t) noexcept { sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f; reset(); }
void MiBeadsModule::reset() noexcept { voices_.fill(Voice{}); for (std::uint32_t i = 0; i < kMaxPolyVoices; ++i) voices_[i].rng = 0x9e3779b9u + i * 101u; }
void MiBeadsModule::setParam(spec::ParamId param, float value) noexcept {
    switch (param) {
        case spec::ParamId::mi_beads_mode: mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2); break;
        case spec::ParamId::mi_beads_time: time_ = clamp01(value); break;
        case spec::ParamId::mi_beads_size: size_ = clamp01(value); break;
        case spec::ParamId::mi_beads_pitch: pitch_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::mi_beads_density: density_ = clamp01(value); break;
        case spec::ParamId::mi_beads_texture: texture_ = clamp01(value); break;
        case spec::ParamId::mi_beads_feedback: feedback_ = std::clamp(value, 0.0f, 0.98f); break;
        case spec::ParamId::mi_beads_mix: mix_ = clamp01(value); break;
        default: break;
    }
}
void MiBeadsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx); const std::uint32_t channels = polyVoiceCount(inputs, 8); setOutputChannels(outputs, 2, channels);
    for (std::uint32_t voiceIndex = 0; voiceIndex < channels; ++voiceIndex) {
        Voice& v = voices_[voiceIndex];
        for (std::uint32_t i = 0; i < n; ++i) {
            const float inL = clampSigned(readInput(inputs, 0, voiceIndex, i), 2.0f);
            const float inR = clampSigned(readInput(inputs, 1, voiceIndex, i), 2.0f);
            const bool trig = readInput(inputs, 2, voiceIndex, i) > 0.5f;
            const bool freeze = readInput(inputs, 3, voiceIndex, i) > 0.5f;
            const float timeCv = clampSigned(readInput(inputs, 4, voiceIndex, i));
            const float pitchCv = clampSigned(readInput(inputs, 5, voiceIndex, i), 4.0f);
            const float densCv = clampSigned(readInput(inputs, 6, voiceIndex, i));
            const float t = clamp01(time_ + timeCv * 0.5f);
            const float p = std::clamp(pitch_ + pitchCv * 12.0f, -24.0f, 24.0f);
            const float dens = clamp01(density_ + densCv * 0.5f);
            const float rate = std::exp2(p / 12.0f);
            const float grainSize = (0.01f + size_ * 0.3f) * sampleRate_;
            const float delaySamples = (0.01f + t * 1.5f) * sampleRate_;
            if (!freeze) { v.bufL[v.write] = inL + readBuf(v.bufL, static_cast<float>(v.write) - delaySamples) * feedback_ * 0.5f; v.bufR[v.write] = inR + readBuf(v.bufR, static_cast<float>(v.write) - delaySamples) * feedback_ * 0.5f; v.write = (v.write + 1) & (kBufSize - 1); }
            float outL = 0.0f, outR = 0.0f;
            if (mode_ == 0) {
                outL = readBuf(v.bufL, static_cast<float>(v.write) - delaySamples);
                outR = readBuf(v.bufR, static_cast<float>(v.write) - delaySamples);
            } else if (mode_ == 2) {
                v.phase += rate * 32.0f / static_cast<float>(kBufSize);
                if (v.phase >= 1.0f) v.phase -= std::floor(v.phase);
                const float pos = v.phase * static_cast<float>(kBufSize);
                outL = readBuf(v.bufL, pos); outR = readBuf(v.bufR, pos);
            } else {
                const bool rising = trig && !v.prevTrig; v.prevTrig = trig;
                v.densityAcc += (0.2f + dens * 20.0f) / sampleRate_;
                const bool spawn = rising || v.densityAcc >= 1.0f;
                if (v.densityAcc >= 1.0f) v.densityAcc = 0.0f;
                if (spawn) {
                    for (auto& g : v.grains) { if (g.amp <= 0.0f) { g.pos = rand01(v.rng) * static_cast<float>(kBufSize); g.age = 0.0f; g.dur = std::max(64.0f, grainSize * (0.5f + rand01(v.rng))); g.rate = rate * (0.9f + 0.2f * texture_ * (rand01(v.rng) - 0.5f)); g.amp = 0.8f; break; } }
                }
                for (auto& g : v.grains) {
                    if (g.amp <= 0.0f) continue;
                    const float env = std::sin(3.1415926535f * clamp01(g.age / g.dur));
                    outL += readBuf(v.bufL, g.pos) * env * g.amp;
                    outR += readBuf(v.bufR, g.pos) * env * g.amp;
                    g.pos += g.rate; if (g.pos >= static_cast<float>(kBufSize)) g.pos -= static_cast<float>(kBufSize);
                    g.age += 1.0f; if (g.age >= g.dur) g.amp = 0.0f;
                }
                outL *= 0.6f; outR *= 0.6f;
            }
            outputs[0].data[voiceIndex][i] = PortBus::sanitizeSample(inL * (1.0f - mix_) + outL * mix_);
            outputs[1].data[voiceIndex][i] = PortBus::sanitizeSample(inR * (1.0f - mix_) + outR * mix_);
            v.prevFreeze = freeze;
        }
    }
}

} // namespace abd::axmod::dsp
