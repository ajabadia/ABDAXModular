#pragma once

#include "Core/IModuleDsp.h"

#include <cstdint>

namespace abd::axmod::dsp {

// Polyphonic bus utility modules (Block D): merge 16 mono inputs, split to 16 mono
// outputs, sum active voices with gain compensation, and spread values per voice index.

class PolyMergeModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::poly_merge; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::uint32_t channels_{4};
};

class PolySplitModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::poly_split; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

class PolySumModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::poly_sum; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int normMode_{1};
    float level_{1.0f};
};

class PolySpreadModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::poly_spread; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float spread_{0.05f};
    std::uint32_t forcedChannels_{0};
    int mode_{0};
};

} // namespace abd::axmod::dsp
