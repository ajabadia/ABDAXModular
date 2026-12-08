#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wave 33: Mutable Instruments desktop-only modules. JUCE-free, float-only,
// fixed per-voice storage and no heap allocation in process(). DSP adapted
// from the MIT-licensed eurorack-master sources; see Wave33MutableModules.cpp.

class MiStagesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_stages; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kSegments = 6;

    struct Voice
    {
        float value{0.0f};
        float start{0.0f};
        float target{0.0f};
        float phase{0.0f};
        int segment{0};
        bool running{false};
        float prevGate{0.0f};
        float prevTrig{0.0f};
    };

    void beginSegment(Voice& voice, float generated) noexcept;
    void finishSegment(Voice& voice, float generated) noexcept;
    int activeSegments() const noexcept { return segments_; }
    float curve(float phase) const noexcept;

    std::array<Voice, kMaxPolyVoices> voices_{};
    double sampleRate_{48000.0};
    int segments_{kSegments};
    int mode_{0};
    int types_[kSegments]{0, 1, 2, 0, 1, 2};
    float shape_{64.0f};
    float level_{64.0f};
    float time_{64.0f};
};

class MiBladesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_blades; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct Svf
    {
        float ic1{0.0f};
        float ic2{0.0f};
    };

    struct Voice
    {
        Svf filters[2]{};
    };

    float shape(float value) const noexcept;
    float filter(Svf& state, float input, float cutoffHz, float resonance, float morph) const noexcept;
    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    float freq_{64.0f};
    float res_{32.0f};
    float morph_{64.0f};
    float drive_{32.0f};
    float fold_{0.0f};
    float crossfade_{0.0f};
    int mode_{0};
};

class MiStreamsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_streams; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct Channel
    {
        float envelope{0.0f};
        float lp{0.0f};
    };

    struct Voice
    {
        Channel channels[2]{};
    };

    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    int mode_{0};
    float shape_{64.0f};
    float mod_{64.0f};
    float level_{64.0f};
};

} // namespace abd::axmod::dsp
