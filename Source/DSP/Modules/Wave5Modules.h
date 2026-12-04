#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstddef>
#include <cstdint>

namespace abd::axmod::dsp {

class SampleAndHoldModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sample_and_hold; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float slewSeconds_{0.0f};
    float threshold_{0.0f};
    float held_{0.0f};
    float slewed_{0.0f};
    float vactrol_{0.0f};
    bool prevTrig_{false};
};

class AnalogOverdriveModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::analog_overdrive; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float drive_{0.5f};
    float mix_{0.5f};
    float symmetry_{0.5f};
    float tone_{0.5f};
    float toneState_{0.0f};
};

class LowPassGateModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::low_pass_gate; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    int mode_{2}; // 0 = VCA, 1 = VCF, 2 = Both
    float attackSeconds_{0.4f};
    float releaseSeconds_{0.6f};
    float resonance_{0.3f};
    float ping_{0.0f};
    float env_{0.0f};
    float lp1_{0.0f};
    float lp2_{0.0f};
    bool prevTrig_{false};
};

class SvfMoffatt12dbModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::svf_moffatt_12db; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float cutoffNorm_{0.0f};
    float resonance_{0.5f};
    int mode_{0}; // 0 = LP, 1 = BP, 2 = HP
    float ic1_{0.0f};
    float ic2_{0.0f};
};

class MorphOsc3340Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::morph_osc_3340; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float phase_{0.0f};
    float subPhase_{0.0f};
    float coarse_{0.5f};
    float fine_{0.5f};
    float fmAmount_{0.0f};
    float morph_{0.5f};
    float pulseWidth_{0.5f};
    float subRatio_{0.0f};
    bool prevSync_{false};
};

class BbdDelayMn3207Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bbd_delay_mn3207; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::size_t kLineSize = 48000;

    std::array<float, kLineSize> line_{};
    double sampleRate_{48000.0};
    std::size_t writeIndex_{0};
    float time_{0.3f};
    float feedback_{0.4f};
    float mix_{0.5f};
    float modDepth_{0.0f};
    float delaySmooth_{14400.0f};
    float lfoPhase_{0.0f};
    float lowpassState_{0.0f};
};

} // namespace abd::axmod::dsp
