#pragma once

#include "Core/IModuleDsp.h"

#include <cstdint>

namespace abd::axmod::dsp {

// Port of Ksoloti mux/mux 4. The manual select offsets a 0..1 CV selection
// over the four inputs; selection is updated per sample and keeps polyphony.
class Mux4Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mux_4; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float select_{0.0f};
};

// Port of conv/bipolar2unipolar, conv/unipolar2bipolar and conv/mtof.
// Mode 2 treats the input as V/Oct with 0 = C4 and outputs Hz / 20 kHz.
class SignalConvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::signal_conv; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int mode_{0};
};

} // namespace abd::axmod::dsp
