#pragma once

#include "Core/IModuleDsp.h"
#include <array>
#include <atomic>
#include "Primitives/abd_slew.hpp"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class NoiseShModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::noise_sh; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::uint32_t rngState_{0x12345678u};
    int mode_{0}; // 0 = White, 1 = Pink
    float heldValue_{0.0f};
    float prevTrig_{0.0f};
    std::array<float, 7> pink_{};
};

class AttenuverterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::attenuverter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float atten_{0.5f};
    float offset_{0.0f};
    int mode_{0}; // 0 = Bipolar, 1 = Unipolar, 2 = Thru
};

class SlewGlideModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::slew_glide; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::SlewLimiter slew_{};
    float riseMs_{10.0f};
    float fallMs_{50.0f};
    float shape_{0.0f};
};

class QuantizerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::quantizer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
    void setTuningTable(const float* table128) noexcept;
    void resetTuningTable() noexcept;

private:
    int scale_{0}; // 0=Chromatic, 1=Major, 2=Minor, 3=Pentatonic
    float transposeSemitones_{0.0f};
    std::array<float, 128> customTable_{};
    std::atomic<bool> hasCustomTuning_{false};
};

class EnvFollowerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_follower; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float attackMs_{5.0f};
    float releaseMs_{80.0f};
    float gain_{1.0f};
    float env_{0.0f};
};

class MidiMonitorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::midi_monitor; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

} // namespace abd::axmod::dsp
