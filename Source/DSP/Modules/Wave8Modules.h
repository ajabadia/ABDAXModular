#pragma once

#include "Core/IModuleDsp.h"
#include "Primitives/abd_wavefolder.hpp"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class RingModModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ring_mod; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float phase_{0.0f};
    float lfoPhase_{0.0f};
    float freqNorm_{0.5f};
    float lfoRate_{0.5f};
    float lfoDepth_{0.0f};
    float waveform_{0.0f};
    float drive_{0.8f};
    float threshold_{0.3f};
    float mix_{0.5f};
};

class WaveShaperModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::wave_shaper; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float transfer(float x) const noexcept;

    float shape_{0.3f};
    float symmetry_{0.5f};
    float gain_{0.5f};
    float tone_{0.5f};
    float mix_{0.4f};
    float toneL_{0.0f};
    float toneR_{0.0f};
};

class WavefolderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::wavefolder; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateTone() noexcept;

    double sampleRate_{48000.0};
    abd::dsp::Wavefolder core_{};
    float drive_{0.5f};
    float symmetry_{0.5f};
    float tone_{0.5f};
    float tune_{0.5f};
    float toneCoeff_{1.0f};
    float lowpass_{0.0f};
};

class ChorusModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::chorus; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kMaxDelaySamples = 8192;

    double sampleRate_{48000.0};
    std::array<float, kMaxDelaySamples> delayL_{};
    std::array<float, kMaxDelaySamples> delayR_{};
    int bufferSize_{1};
    int writePos_{0};
    float phase_{0.0f};
    float rate_{0.5f};
    float depth_{0.5f};
    float mix_{0.5f};
};

class Phaser4Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::phaser4; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kStages = 4;

    double sampleRate_{48000.0};
    std::array<float, kStages> x1L_{};
    std::array<float, kStages> y1L_{};
    std::array<float, kStages> x1R_{};
    std::array<float, kStages> y1R_{};
    float fbL_{0.0f};
    float fbR_{0.0f};
    double lfoPhase_{0.0};
    float rate_{0.5f};
    float depth_{0.5f};
    float feedback_{0.0f};
    float minHz_{200.0f};
    float maxHz_{5500.0f};
};

class ReverbFdnModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::reverb_fdn; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kNumDelays = 8;
    static constexpr int kNumAllpasses = 4;
    static constexpr int kMaxDelaySamples = 8192;
    static constexpr int kMaxAllpassSamples = 2048;

    void updateDelayLengths() noexcept;

    double sampleRate_{48000.0};
    float size_{0.5f};
    float decay_{0.5f};
    float diffusion_{0.5f};
    float damping_{0.5f};
    float mix_{0.4f};

    std::array<std::array<float, kMaxDelaySamples>, kNumDelays> delays_{};
    std::array<int, kNumDelays> delaySize_{};
    std::array<int, kNumDelays> delayPos_{};
    std::array<float, kNumDelays> dampingState_{};

    std::array<std::array<float, kMaxAllpassSamples>, kNumAllpasses> apL_{};
    std::array<std::array<float, kMaxAllpassSamples>, kNumAllpasses> apR_{};
    std::array<int, kNumAllpasses> apSize_{};
    std::array<int, kNumAllpasses> apPos_{};
};

} // namespace abd::axmod::dsp
