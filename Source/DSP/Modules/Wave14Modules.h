#pragma once

#include "Core/IModuleDsp.h"

#include "SynthCore/DwgsOscillator.h"
#include "SynthCore/ModSequencer.h"
#include "SynthCore/MultiStageEnvelope.h"
#include "SynthCore/VoxWaveOscillator.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Oleada 14: oscilador vocal, banco DWGS, envolvente CZ de 8 etapas y mod
// sequencer de 16 pasos. El DSP vive en ABDShared; estos adaptadores solo
// traducen puertos y parametros, sin reservar heap en process().

class VoxOscModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vox_osc; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::synth::VoxWaveOscillator, kMaxPolyVoices> oscs_{};
    float vowel_{0.0f};
    float formant_{0.0f};
    float fine_{0.0f};
};

class DwgsOscModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::dwgs_osc; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::synth::DwgsOscillator, kMaxPolyVoices> oscs_{};
    int wave_{0};
    float coarse_{0.0f};
    float fine_{0.0f};
};

class CzEnv8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::cz_env8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyStage(int index) noexcept;

    std::array<abd::synth::MultiStageEnvelope, kMaxPolyVoices> envs_{};
    std::array<bool, kMaxPolyVoices> gateHigh_{};
    std::array<float, 8> rates_{0.9f, 0.8f, 0.99f, 0.8f, 0.7f, 0.7f, 0.7f, 0.7f};
    std::array<float, 8> levels_{1.0f, 0.5f, 0.5f, 0.0f, 0.3f, 0.0f, 0.2f, 0.0f};
    int sustainPoint_{2};
    int endPoint_{3};
};

class ModSeq16Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mod_seq_16; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyMode() noexcept;

    abd::synth::ModSequencer seq_{};
    std::array<float, 16> steps_{};
    int length_{16};
    int mode_{0};
    int motion_{0};
    int rate_{3};
    bool resetHigh_{false};
};

} // namespace abd::axmod::dsp
