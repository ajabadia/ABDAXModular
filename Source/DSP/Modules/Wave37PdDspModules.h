#pragma once

#include "Core/IModuleDsp.h"
#include <array>
#include <cstdint>

namespace abd::axmod::dsp
{

class HilbertModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::hilbert; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct Allpass2 { float x1{0.0f}, x2{0.0f}, y1{0.0f}, y2{0.0f}; };
    std::array<Allpass2, 4> branchA_{};
    std::array<Allpass2, 4> branchB_{};
    float delayA_{0.0f};
};

class ComplexModModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::complex_mod; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float gain_{1.0f};
};

class BonkModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bonk; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float thresh_{0.25f};
    float minTimeMs_{50.0f};
    float mask_{0.5f};
    float fastEnv_{0.0f};
    float slowEnv_{0.0f};
    float vel_{0.0f};
    std::uint32_t pulseRem_{0};
    std::uint32_t refractRem_{0};
};

class MultiTapDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::multi_tap_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxSamples = 96000;
    double sampleRate_{48000.0};
    std::array<float, 4> times_{0.125f, 0.25f, 0.375f, 0.5f};
    float feedback_{0.25f};
    float mix_{0.5f};
    std::uint32_t writePos_{0};
    std::array<float, kMaxSamples> buffer_{};
};

} // namespace abd::axmod::dsp
