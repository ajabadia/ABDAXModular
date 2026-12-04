#pragma once

#include "Core/IModuleDsp.h"

#include "DspEffects/DspCombulator.h"
#include "DspEffects/DspDecimDelay.h"
#include "DspEffects/DspEnhancer.h"

#include <cstdint>

namespace abd::axmod::dsp {

// Oleada 13: delay lo-fi con decimacion, excitador de tres bandas y red de
// combs cruzados. El DSP vive en ABDShared; estos adaptadores solo traducen
// puertos y parametros normalizados, sin reservar heap en process().

class DecimDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::decim_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyAll() noexcept;

    abd::dsp::DspDecimDelay delay_{};
    float mix_{0.3f};
    float time_{0.3f};
    float downsample_{0.0f};
    float bitReduce_{0.8f};
    float cutoff_{0.8f};
    float resonance_{0.2f};
    float feedL_{0.3f};
    float feedR_{0.3f};
    int filterType_{0};
    int factorL_{4};
    int factorR_{4};
    bool decimatePre_{true};
};

class EnhancerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::enhancer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyAll() noexcept;

    abd::dsp::DspEnhancer enhancer_{};
    float outGain_{0.5f};
    float spread_{0.3f};
    float bassGain_{0.3f};
    float bassFreq_{0.3f};
    float midGain_{0.3f};
    float midQ_{0.3f};
    float hiGain_{0.3f};
    float hiFreq_{0.3f};
    bool solo_{false};
};

class CombulatorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::combulator; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    void applyAll() noexcept;

    abd::dsp::DspCombulator comb_{};
    float mix_{0.4f};
    float delayL_{0.25f};
    float delayR_{0.35f};
    float feedback_{0.5f};
    float damping_{0.3f};
};

} // namespace abd::axmod::dsp
