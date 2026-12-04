#pragma once

#include "Core/IModuleDsp.h"

#include "DspEffects/DspChorusD.h"
#include "DspEffects/DspMidasEQ.h"
#include "DspEffects/DspPatternFreeze.h"
#include "DspEffects/DspPitchShifter.h"
#include "DspEffects/DspSpectralDelay.h"
#include "LutDSP/LutFilter.h"
#include "LutDSP/models/lut_roland_aira_bitrazer_filter.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wrappers de la oleada 10: el DSP vive en ABDShared y aqui solo se adapta al
// contrato de modulo (puertos, parametros normalizados y cero heap en process).
class ChorusDModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::chorus_d; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspChorusD chorus_{};
    int mode_{1};
    float mix_{0.5f};
};

class PitchShifterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pitch_shifter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updatePitch(float cv) noexcept;

    abd::dsp::DspPitchShifter shifter_{};
    float semitones_{0.0f};
    float fineCents_{0.0f};
    float mix_{0.5f};
};

class SpectralDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::spectral_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspSpectralDelay delay_{};
};

class PatternFreezeModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pattern_freeze; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspPatternFreeze freeze_{};
    std::array<float, kSubBlockSize> wetL_{};
    std::array<float, kSubBlockSize> wetR_{};
    float length_{0.3f};
    float feedback_{0.6f};
    float regenerate_{0.5f};
    float mix_{0.4f};
    float wetGain_{0.0f};
    bool frozen_{false};
    bool prevTrig_{false};
};

class MidasEqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::midas_eq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspMidasEQ eq_{};
};

class BitrazerVcfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bitrazer_vcf; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void updateFilter(float cutoffCv) noexcept;

    abd::lutdsp::FilterLut filter_{};
    float cutoff_{0.35f};
    float resonance_{0.2f};
    float drive_{0.2f};
    double sampleRate_{48000.0};
};

} // namespace abd::axmod::dsp
