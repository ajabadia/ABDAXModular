#pragma once

#include "Core/IModuleDsp.h"
#include "DspCore/DspJunoVCF.h"
#include "DspCore/DspKorgMS20.h"
#include "DspCore/DspTb303DiodeLadder.h"
#include "SynthCore/EnvelopeAnalog.h"
#include "SynthCore/LfoAnalog.h"
#include "SynthCore/OscVcoMinMg.h"

#include <cstdint>

namespace abd::axmod::dsp {

class JunoVcfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::juno_vcf; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { vcf_.reset(); }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::JunoVCF_ZDF vcf_{static_cast<abd::dsp::JunoVCF_ZDF::Mode>(0)};
    float cutoffHz_{1000.0f};
    float resonance_{0.5f};
    float drive_{0.0f};
};

class Tb303VcfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tb303_vcf; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { vcf_.reset(); }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::Tb303DiodeLadderFilter vcf_{};
    float cutoffHz_{800.0f};
    float resonance_{0.5f};
};

class Ms20VcfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ms20_vcf; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { vcf_.reset(); }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::KorgMS20VCF vcf_{};
    float cutoffHz_{1000.0f};
    float resonance_{0.5f};
};

class EnvAnalogModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_analog; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { env_.reset(); prevGate_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::EnvelopeAnalog env_{};
    float a_{0.01f}, d_{0.3f}, s_{0.7f}, r_{0.4f};
    bool prevGate_{false};
};

class LfoAnalogModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::lfo_analog; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { lfo_.reset(); }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LfoAnalog lfo_{};
};

class MinMgVcoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::minmg_vco; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override { osc_.reset(); }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::OscVcoMinMg osc_{};
    float coarseSemitones_{0.0f};
    float fineCents_{0.0f};
};

} // namespace abd::axmod::dsp
