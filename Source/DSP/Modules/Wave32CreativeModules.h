#pragma once

#include "Core/IModuleDsp.h"
#include <array>
#include <atomic>
#include <cstdint>

namespace abd::axmod::dsp {

class SeqSwitch1To4Module final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::seq_switch_1_4; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int steps_{4};
    int currentStep_{0};
    bool prevClk_{false};
    bool prevRst_{false};
};

class SeqSwitch4To1Module final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::seq_switch_4_1; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int steps_{4};
    int currentStep_{0};
    bool prevClk_{false};
    bool prevRst_{false};
};

class MsegModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mseg; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
    void setTable(const float* table128) noexcept;

private:
    double sampleRate_{48000.0};
    float rateHz_{1.0f};
    int mode_{0}; // 0=Env, 1=LFO
    double phase_{0.0};
    bool active_{false};
    bool prevGate_{false};
    bool prevTrig_{false};
    std::array<float, 128> table_{};
    std::atomic<bool> hasCustomTable_{false};
};

class ChordGenModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::chord_gen; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int chordType_{0}; // 0=Major, 1=Minor, 2=Maj7, 3=Min7, 4=Sus4, 5=Dim
};

class XyPadModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::xy_pad; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float x_{0.5f};
    float y_{0.5f};
    float gate_{0.0f};
};

class BlankPanelModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::blank_panel; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext&, const PortBus*, PortBus*) noexcept override {}
};

} // namespace abd::axmod::dsp
