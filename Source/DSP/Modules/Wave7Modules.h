#pragma once

#include "Core/IModuleDsp.h"

#include <cstdint>

namespace abd::axmod::dsp {

class PanCvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pan_cv; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float pan_{0.5f};
};

class RandCvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rand_cv; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateSlew() noexcept;

    static constexpr std::uint32_t kSeed = 0x9E3779B9u;

    double sampleRate_{48000.0};
    std::uint32_t rngState_{kSeed};
    float range_{1.0f};
    float slew_{0.0f};
    float slewCoeff_{1.0f};
    float target_{0.0f};
    float value_{0.0f};
    bool prevClock_{false};
};

class StompDriveModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::stomp_drive; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { lowpass_ = 0.0f; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateTone() noexcept;

    double sampleRate_{48000.0};
    float drive_{0.5f};
    float tone_{0.5f};
    float level_{0.8f};
    float toneCoeff_{1.0f};
    float lowpass_{0.0f};
};

class EdrumKickModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::edrum_kick; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateCoeffs() noexcept;

    double sampleRate_{48000.0};
    float tune_{0.35f};
    float decay_{0.3f};
    float punch_{0.5f};
    float drive_{0.2f};
    float ampCoeff_{0.999f};
    float pitchCoeff_{0.999f};
    float phase_{0.0f};
    float ampEnv_{0.0f};
    float pitchEnv_{0.0f};
    bool prevTrigger_{false};
};

class MacroOscModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::macro_osc; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { phase_ = 0.0f; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float phase_{0.0f};
    float sub_{0.3f};
    float fund_{0.8f};
    float h2_{0.2f};
    float h3_{0.15f};
    float h4_{0.1f};
    float h5_{0.05f};
    float h6_{0.03f};
    float h7_{0.02f};
};

} // namespace abd::axmod::dsp
