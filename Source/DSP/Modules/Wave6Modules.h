#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class MathOpsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::math_ops; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float divFloor_{0.01f};
    bool invertB_{false};
};

class ComparatorLogicModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::comparator_logic; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { flipFlopQ_ = false; prevCmp_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float threshold_{0.0f};
    bool flipFlopMode_{true};
    bool flipFlopQ_{false};
    bool prevCmp_{false};
    bool prevRst_{false};
};

class ClockDividerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::clock_divider; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { count_ = 0; prevClk_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::uint32_t count_{0};
    int maxDiv_{8};
    bool prevClk_{false};
    bool prevRst_{false};
};

class StepSeq16Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::step_seq_16; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { stepIndex_ = 0; prevClk_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 16> steps_{};
    std::uint32_t stepIndex_{0};
    bool prevClk_{false};
    bool prevRst_{false};
};

class CrossfaderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::crossfader; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float amount_{0.5f};
};

class RectifierModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rectifier; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int mode_{0}; // 0 = Half-wave, 1 = Full-wave, 2 = Pass through
};

} // namespace abd::axmod::dsp
