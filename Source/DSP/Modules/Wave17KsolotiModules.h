#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 17: shift-register step
// generator, eight channel mixer, smoothed 1-to-8 distributor, five band
// graphic equalizer and allpass diffusion cell. Fixed arrays only.

// Port of seq/lfsrseq: every trigger shifts a feedback register and the low bit
// decides whether the step fires, with reset and load inputs.
class LfsrSeqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::lfsr_seq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::uint32_t, kMaxPolyVoices> state_{};
    std::array<float, kMaxPolyVoices> prevTrig_{};
    std::array<float, kMaxPolyVoices> prevReset_{};
    std::array<float, kMaxPolyVoices> prevLoad_{};
    double sampleRate_{48000.0};
};

// Port of mix/mix 8 g: eight inputs with own gain plus a unity bus input.
class Mixer8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mixer_8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 8> gain_{};
    double sampleRate_{48000.0};
};

// Port of cpwitz/demux/demux smooth 8: sends the input to the selected outlet,
// leaves the others on their default signal and crossfades with rise and fall.
class Demux8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::demux_8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<float, 8>, kMaxPolyVoices> level_{};
    double sampleRate_{48000.0};
    float riseMs_{10.0f};
    float fallMs_{10.0f};
};

// Port of filter/eq5hq: low shelf at 100 Hz, three peaks and a high shelf, each
// one trimmed by its own gain in decibels.
class GraphicEqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::graphic_eq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kBands = 5;

    std::array<std::array<double, kBands * 2>, kMaxPolyVoices> state_{};
    std::array<float, kBands> gainDb_{};
    double sampleRate_{48000.0};
};

// Port of filter/allpass: short diffusion delay with feedback gain, the same
// cell used inside a reverb to smear transients without colouring the tone.
class AllpassSectionModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::allpass_section; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxSamples = 16384;

    std::array<float, kMaxSamples> inputLine_{};
    std::array<float, kMaxSamples> outputLine_{};
    std::uint32_t write_{0};
    double sampleRate_{48000.0};
    float gain_{0.5f};
    float delayMs_{20.0f};
};

} // namespace abd::axmod::dsp
