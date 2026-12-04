#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 18: rate limiter,
// ratchet pulse train, up/down counter with carry, 1-of-8 gate decoder and
// slope detector. Fixed arrays only, no heap inside process().

// Port of dist/slew: caps how fast the signal may move, turning edges into ramps.
class SlewLimiterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::slew_limiter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float slew_{0.2f};
};

// Port of logic/until: start fires a pulse train, stop cuts it, pause freezes the
// counter while the pulse train keeps running.
class BurstGateModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::burst_gate; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::uint32_t, kMaxPolyVoices> state_{};
    std::array<std::uint32_t, kMaxPolyVoices> tick_{};
    std::array<float, kMaxPolyVoices> prevStart_{};
    std::array<float, kMaxPolyVoices> prevStop_{};
    double sampleRate_{48000.0};
};

// Port of logic/counter2: counts up and down, wraps with a carry pulse.
class StepCounterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::step_counter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::int32_t, kMaxPolyVoices> count_{};
    std::array<float, kMaxPolyVoices> prevInc_{};
    std::array<float, kMaxPolyVoices> prevDec_{};
    std::array<float, kMaxPolyVoices> prevReset_{};
    double sampleRate_{48000.0};
    std::int32_t maximum_{8};
};

// Port of logic/decode/int 8: one of eight gates opens with the incoming index.
class GateDecoderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::gate_decoder; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
};

// Port of filter/delta: difference between the current and the previous sample.
class DeltaModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::delta; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> previous_{};
    double sampleRate_{48000.0};
};

} // namespace abd::axmod::dsp
