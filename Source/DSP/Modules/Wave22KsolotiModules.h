#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 22: a leaky integrator, a
// wrapped CV staircase, a pulse interval timer, a CV-modulated allpass, an
// inverting polarizer, a gate stretcher, a hold/decay envelope and a triggered
// CV accumulator. Fixed arrays only, no heap inside process().

// Port of filter/integrator leaky: a running sum that loses a slice every block.
class LeakyIntegratorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::leaky_integrator; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> value_{};
    double sampleRate_{48000.0};
};

// Port of math/wrap: multiplies by 2^bits and keeps the fractional part.
class CvWrapModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::cv_wrap; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float bits_{7.0f};
};

// Port of timer/timeri: time between a start edge and a stop edge.
class PulseTimerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pulse_timer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::uint32_t, kMaxPolyVoices> ticks_{};
    std::array<float, kMaxPolyVoices> latched_{};
    std::array<bool, kMaxPolyVoices> running_{};
    std::array<bool, kMaxPolyVoices> startHigh_{};
    std::array<bool, kMaxPolyVoices> stopHigh_{};
};

// Port of jho/filter/allpass m: Schroeder allpass whose coefficient comes from CV.
class AllpassCvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::allpass_cv; }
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
    float delayMs_{20.0f};
};

// Port of phi/mix/inv cf1cv: gain from -1 to +1, moved by the knob and the CV.
class PolarizerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::polarizer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float invert_{0.0f};
};

// Port of timer/pulselength: every trigger opens a gate of the given length.
class PulseStretchModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pulse_stretch; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> remaining_{};
    std::array<bool, kMaxPolyVoices> trigHigh_{};
    double sampleRate_{48000.0};
    float length_{0.1f};
};

// Port of env/hd lin m: full level while the gate is high, linear fall after it.
class HdEnvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::hd_env; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> value_{};
    double sampleRate_{48000.0};
    float decay_{0.4f};
};

// Port of math/accu_sat: adds the input to a stored total on every trigger.
class CvAccumulatorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::cv_accumulator; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> total_{};
    std::array<bool, kMaxPolyVoices> trigHigh_{};
    std::array<bool, kMaxPolyVoices> resetHigh_{};
};

} // namespace abd::axmod::dsp
