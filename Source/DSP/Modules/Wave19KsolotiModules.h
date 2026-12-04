#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 19: triangle VCO, hard-synced
// square, looping ADSR, gaussian noise and sine LFO. Fixed arrays only, no heap
// inside process().

// Port of osc/tri: band-limited triangle oscillator.
class TriVcoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tri_vco; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<double, kMaxPolyVoices> triangle_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
};

// Port of osc/square sync: polyBLEP square whose phase restarts on the SYNC edge.
class SyncSquareModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sync_square; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> prevSync_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
};

// Port of ksoloti/env/adsr loop: exponential ADSR that retriggers while LOOP is high.
class LoopEnvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::loop_env; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    enum class Stage : std::uint8_t { idle, attack, decay, sustain, release };

    std::array<Stage, kMaxPolyVoices> stage_{};
    std::array<float, kMaxPolyVoices> value_{};
    std::array<float, kMaxPolyVoices> prevGate_{};
    double sampleRate_{48000.0};
    float attack_{0.01f};
    float decay_{0.3f};
    float sustain_{0.7f};
    float release_{0.4f};
};

// Port of noise/gaussian: sum of eight LCG generators, bell shaped like white noise.
class NoiseGaussModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::noise_gauss; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<std::uint32_t, 8>, kMaxPolyVoices> seeds_{};
    double sampleRate_{48000.0};
    std::uint32_t counter_{0u};
};

// Port of lfo/sine r: sine LFO with reset edge and phase start inlet.
class LfoSineModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::lfo_sine; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> prevReset_{};
    double sampleRate_{48000.0};
    float rate_{1.0f};
};

} // namespace abd::axmod::dsp
