#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Polo/cero de un coeficiente (rpole~, rzero~, rzero_rev~) y su version compleja
// (cpole~, czero~, czero_rev~). Estado por voz en arrays fijos, sin heap.
class PoleZeroModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pole_zero; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    // Un modo activo por modulo: la memoria es y[n-1] en polo y x[n-1] en cero.
    std::array<float, kMaxPolyVoices> state_{};
    float coef_{0.0f};
    int mode_{0};
};

class PoleZeroCModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pole_zero_c; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> stateRe_{};
    std::array<float, kMaxPolyVoices> stateIm_{};
    float coefRe_{0.0f};
    float coefIm_{0.0f};
    int mode_{0};
};

} // namespace abd::axmod::dsp
