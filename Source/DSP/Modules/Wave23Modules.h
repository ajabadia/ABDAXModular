#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Desktop-only classic Eurorack modules added in wave 23: a Euclidean
// sequencer, a Turing-machine sequencer, a Bernoulli trigger router, a chaotic
// LFO, a 4x4 matrix mixer, a quad VCA, a sub-octave divider and a Karplus-Strong
// string. Fixed arrays only, no heap inside process().

// Euclidean rhythm: distributes `pulses` hits over `steps` with Bjorklund.
class EuclideanSeqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::euclidean_seq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int steps_{8};
    int pulses_{5};
    int rotation_{0};
    std::uint32_t step_{0};
    std::array<bool, 16> pattern_{};
    bool prevClock_{false};
    bool prevReset_{false};
    bool prevHit_{false};
};

// Turing machine: a rotating bit register whose loop mutates with `prob`.
class TuringSeqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::turing_seq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float prob_{0.5f};
    int length_{8};
    int scale_{0};
    int range_{2};
    std::uint32_t reg_{0};
    std::uint32_t rng_{0x9E3779B9u};
    bool prevClock_{false};
    float cv_{0.0f};
    float pulse_{0.0f};
};

// Bernoulli gate: every trigger is routed to one of two outputs.
class BernoulliGateModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bernoulli_gate; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float prob_{0.5f};
    std::uint32_t rng_{0x2545F491u};
    bool prevTrig_{false};
    float outA_{0.0f};
    float outB_{0.0f};
};

// Lorenz attractor: three organic CVs that never repeat exactly.
class ChaosLfoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::chaos_lfo; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double x_{0.1};
    double y_{0.0};
    double z_{0.0};
    double sampleRate_{48000.0};
    float rate_{0.5f};
    float chaos_{0.6f};
    float damp_{0.3f};
};

// 4 inputs x 4 outputs with sixteen bipolar gains.
class MatrixMixer4x4Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::matrix_mixer_4x4; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 16> gains_{};
};

// Four VCAs sharing a summed output.
class QuadVcaModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::quad_vca; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 4> levels_{};
    int response_{1};
};

// Square sub-octaves from zero crossings of the input.
class SubOctaveModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sub_octave; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float blend_{0.5f};
    double sampleRate_{48000.0};
    std::array<float, kMaxPolyVoices> prevIn_{};
    std::array<float, kMaxPolyVoices> envelope_{};
    std::array<bool, kMaxPolyVoices> sub1_{};
    std::array<bool, kMaxPolyVoices> sub2_{};
    std::array<bool, kMaxPolyVoices> flip_{};
};

// Karplus-Strong plucked string, one fixed delay line per voice.
class KarplusStringModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::karplus_string; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxDelay = 4096;

    std::array<std::array<float, kMaxDelay>, kMaxPolyVoices> lines_{};
    std::array<std::uint32_t, kMaxPolyVoices> write_{};
    std::array<std::uint32_t, kMaxPolyVoices> rng_{};
    std::array<float, kMaxPolyVoices> filtered_{};
    std::array<float, kMaxPolyVoices> prevNoise_{};
    std::array<bool, kMaxPolyVoices> prevTrig_{};
    double sampleRate_{48000.0};
    float tune_{0.0f};
    float damping_{0.5f};
    float brightness_{0.6f};
    float decay_{0.6f};
};

} // namespace abd::axmod::dsp
