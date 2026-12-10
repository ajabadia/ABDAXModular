#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wave 34: original MIT implementations of four Mutable Instruments-style
// desktop modules. Fixed storage only; process() performs no heap work.

class MiElementsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_elements; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kModes = 24;
    static constexpr int kReverbSize = 4096;

    struct Mode { float ic1{0.0f}; float ic2{0.0f}; };
    struct Voice
    {
        Mode modes[kModes]{};
        float bowPhase{0.0f};
        float strike{0.0f};
        float strikeNoise{0.0f};
        float blow{0.0f};
        float reverb[kReverbSize]{};
        int reverbPos{0};
        float reverbLp{0.0f};
        bool prevGate{false};
        std::uint32_t randomState{0x12345678u};
    };

    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    float coarse_{0.0f};
    float geometry_{0.35f};
    float brightness_{0.55f};
    float damping_{0.35f};
    float damp_{0.45f};
    float position_{0.45f};
    float space_{0.25f};
    int exciter_{0};
};

class MiFramesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_frames; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kChannels = 4;

    struct Voice { float phase{0.0f}; };
    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    float frame_{0.0f};
    float modulation_{0.15f};
    float shift_{0.0f};
    float channels_[kChannels]{1.0f, 1.0f, 1.0f, 1.0f};
};

class MiEdgesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_edges; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kChiptuneVoices = 4;

    struct Chiptune
    {
        float phase{0.0f};
        float pw{0.5f};
        std::uint32_t lfsr{1u};
    };
    struct Voice { Chiptune chip[kChiptuneVoices]; };

    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    float pw1_{0.5f};
    float pw2_{0.5f};
    float triBits_{4.0f};
    float lfsrMode_{0.0f};
    float levels_[kChiptuneVoices]{1.0f, 1.0f, 1.0f, 1.0f};
};

class MiPeaksModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_peaks; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct Processor
    {
        float phase{0.0f};
        float env{0.0f};
        float drumPhase{0.0f};
        float drumEnv{0.0f};
        bool prevTrig{false};
    };
    struct Voice { Processor procs[2]{}; };

    float sampleRate_{48000.0f};
    std::array<Voice, kMaxPolyVoices> voices_{};
    int mode_{0};
    float p1a_{0.3f}; float p1b_{0.4f}; float p2a_{0.5f}; float p2b_{0.5f};
};

} // namespace abd::axmod::dsp
