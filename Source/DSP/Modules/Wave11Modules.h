#pragma once

#include "Core/IModuleDsp.h"

#include "DspEffects/DspAnalogTapeDelay.h"
#include "DspEffects/DspAutoPan.h"
#include "DspEffects/DspFlanger.h"
#include "DspEffects/DspRotarySpeaker.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wrappers de la oleada 11: sample_player propio + cuatro FX directos de
// ABDShared. Todo el DSP vive fuera de este adaptador; process no reserva heap.
class SamplePlayerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sample_player; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateEnvelopeCoeff() noexcept;

    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float start_{0.0f};
    float decay_{0.4f};
    float envelopeCoeff_{0.999f};
    float position_{0.0f};
    float envelope_{0.0f};
    int bank_{0};
    bool reverse_{false};
    bool active_{false};
    bool prevTrigger_{false};
};

class TapeDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tape_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspAnalogTapeDelay delay_{};
    float mix_{0.45f};
    float time_{0.35f};
    float feedback_{0.4f};
    float wobble_{0.25f};
    float saturation_{0.18f};
    float tone_{0.65f};
};

class FlangerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::flanger; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspFlanger flanger_{};
    float rate_{0.3f};
    float depthL_{0.55f};
    float depthR_{0.55f};
    float baseDelay_{0.22f};
    float phase_{0.25f};
    float feedback_{0.35f};
};

class RotarySpeakerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rotary_speaker; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspRotarySpeaker rotary_{};
    float loSpeed_{0.3f};
    float hiSpeed_{0.75f};
    float accel_{0.5f};
    float distance_{0.4f};
    float balance_{0.5f};
    bool fast_{false};
};

class AutoPanModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::auto_pan; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspAutoPan panner_{};
    float speed_{0.4f};
    float wave_{0.5f};
    float depth_{0.7f};
    float envSpeed_{0.3f};
    float envDepth_{0.3f};
    float attack_{0.2f};
    float release_{0.4f};
    float hold_{0.2f};
};

} // namespace abd::axmod::dsp
