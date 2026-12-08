#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 16: biquad notch,
// pink noise source, LFSR burst generator, CV gate delay and additive sines.
// Every buffer lives in fixed arrays so process() never touches the heap.

// Port of jho/filter/notch: band-reject biquad with tuned frequency and Q.
class NotchFilterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::notch_filter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    // x1, x2, y1, y2 per voice.
    std::array<std::array<double, 4>, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float resonance_{0.25f};
};

// Port of noise/pink: seven-octave dyadic pink noise with a cheap LFSR.
class PinkNoiseModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pink_noise; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kOctaves = 7;

    std::array<float, kOctaves> rows_{};
    std::uint32_t seed_{0x830af41eu};
    std::uint32_t step_{0};
    double sampleRate_{48000.0};
};

// Port of pulse/lfsrburst 8: every trigger fires 255 samples of pseudo random
// gates at audio rate, which sounds like bursts of digital grain.
class LfsrBurstModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::lfsr_burst; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::uint32_t, kMaxPolyVoices> state_{};
    std::array<std::int32_t, kMaxPolyVoices> count_{};
    std::array<float, kMaxPolyVoices> prevTrigger_{};
    double sampleRate_{48000.0};
};

// Port of timer/delayedpulsedurationm: one delayed pulse per trigger, with CV
// over delay and length while a new trigger cancels the armed one.
class GateDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::gate_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::int32_t, kMaxPolyVoices> waitSamples_{};
    std::array<std::int32_t, kMaxPolyVoices> holdSamples_{};
    std::array<float, kMaxPolyVoices> prevTrigger_{};
    double sampleRate_{48000.0};
    float delayMs_{10.0f};
    float lengthMs_{60.0f};
};

// Port of cpwitz/osc/sine harmonics: sub octave, fundamental and partials up
// to the seventh, each with its own level and CV, using pure intervals.
class SineHarmonicsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sine_harmonics; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kPartials = 8;

    std::array<std::array<double, kPartials>, kMaxPolyVoices> phase_{};
    std::array<float, kPartials> level_{};
    std::array<float, kMaxPolyVoices> prevSync_{};
    double sampleRate_{48000.0};
};

} // namespace abd::axmod::dsp
