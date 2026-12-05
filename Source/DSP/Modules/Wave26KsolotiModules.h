#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Port of cpwitz/delay/triggered buffer: micro-buffer that stores one averaged
// sample per trigger and plays back the oldest with smoothing.
class TriggeredBufferModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::triggered_buffer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kBufferSize = 1024;
    static constexpr std::uint32_t kMask = kBufferSize - 1;

    std::array<std::array<float, kBufferSize>, kMaxPolyVoices> buffer_{};
    std::array<std::uint32_t, kMaxPolyVoices> pos_{};
    std::array<float, kMaxPolyVoices> lastTrigger_{};
    std::array<float, kMaxPolyVoices> valOut_{};
    std::array<float, kMaxPolyVoices> valTarget_{};
    std::array<float, kMaxPolyVoices> accu_{};
    std::array<std::uint32_t, kMaxPolyVoices> sampleCount_{};
};

// Port of phi/clock/ppq2quant: converts a 24 PPQ clock into a rhythmic gate.
class Ppq2ResolutionModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ppq2resolution; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of cpwitz/env/ahd-delayed: AHD envelope with an initial delay.
class AhdDelayedModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ahd_delayed; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> value_{};
    std::array<float, kMaxPolyVoices> delayAcc_{};
    std::array<bool, kMaxPolyVoices> triggered_{};
    double sampleRate_{48000.0};
    float delay_{0.3f};
    float attack_{0.3f};
    float decay_{0.5f};
};

// Port of drj/lfo/multi_wave: quadrature multi-waveform LFO.
class DualMultiWaveModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::dual_multi_wave; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<bool, kMaxPolyVoices> prevReset_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float pw_{0.5f};
    float amp_{1.0f};
    bool unipolar_{false};
    int wave_{1};
};

// Port of drj/audio/stereo_vol: stereo volume control.
class StereoVolModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::stereo_vol; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

} // namespace abd::axmod::dsp