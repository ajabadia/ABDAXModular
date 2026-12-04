#pragma once

#include "Core/IModuleDsp.h"

#include "DspCore/DspNeuronEnvelope.h"
#include "DspEffects/DspDuckingDelay.h"
#include "DspEffects/DspMS2000VoiceDistortion.h"
#include "DspEffects/DspNoiseGate.h"
#include "DspEffects/MasterSafetyLimiter.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Oleada 12: envolvente libre 4L4T, puerta de ruido, distorsion de cabina,
// delay con ducking y limitador maestro. El DSP vive en ABDShared y estos
// adaptadores solo traducen puertos/parametros; process() no reserva heap.

class NoiseGateModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::noise_gate; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspNoiseGate gate_{};
    float threshold_{0.5f};
    float range_{0.5f};
    float attack_{0.2f};
    float release_{0.3f};
    float hold_{0.2f};
    float punch_{0.5f};
    int mode_{0};
};

class CabinetDistModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::cabinet_dist; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspMS2000VoiceDistortion left_{};
    abd::dsp::DspMS2000VoiceDistortion right_{};
    float drive_{0.75f};
    float mix_{0.5f};
};

class DuckingDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ducking_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspDuckingDelay delay_{};
    float mix_{0.35f};
    float time_{0.35f};
    float feedback_{0.45f};
    float threshold_{0.5f};
    float ratio_{0.6f};
};

class Env4L4tModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_4l4t; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyAll() noexcept;

    std::array<abd::dsp::DspNeuronShaper4T4L, kMaxPolyVoices> env_{};
    std::array<float, kMaxPolyVoices> prevGate_{};
    std::array<float, kMaxPolyVoices> prevTrig_{};
    std::uint32_t lastChannels_{1};
    float levels_[4]{0.0f, 0.5f, -0.5f, 0.0f};
    float times_[4]{0.1f, 0.25f, 0.35f, 0.25f};
    bool repeat_{false};
    double sampleRate_{48000.0};
};

class MasterLimiterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::master_limiter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::MasterSafetyLimiter limiter_{};
    float ceiling_{0.983f};
    float release_{0.111f};
    bool enabled_{true};
};

} // namespace abd::axmod::dsp
