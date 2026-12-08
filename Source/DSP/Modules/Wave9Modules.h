#pragma once

#include "Core/IModuleDsp.h"
#include "DspEffects/DspFairComp.h"
#include "DspEffects/DspFrequencyShifter.h"
#include "DspEffects/DspResonator.h"
#include "DspEffects/DspShimmerDelay.h"
#include "DspEffects/DspSolinaEnsemble.h"
#include "DspEffects/DspVocoder.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class FairCompModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::fair_comp; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspFairComp core_{};
    float sidechainEnvelope_{0.0f};
    float sampleRate_{48000.0f};
    float timeConstLM_{0.5f};
    float inputGainLM_{0.5f};
    float thresholdLM_{0.5f};
    float dcBiasLM_{0.5f};
    float outputGainLM_{0.75f};
    float timeConstRS_{0.5f};
};

class FreqShifterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::freq_shifter; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspFrequencyShifter core_{};
};

class Ms2000EnsembleModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ms2000_ensemble; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kMaxDelaySamples = 16384;

    float readDelay(float delaySamples) const noexcept;

    double sampleRate_{48000.0};
    std::array<float, kMaxDelaySamples> delay_{};
    int bufferSize_{1};
    int writePos_{0};
    double slowPhase_{0.0};
    double fastPhase_{0.0};
    float speed_{0.4f};
    float depth_{0.5f};
};

class NimbusGranularModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::nimbus_granular; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kMaxGrains = 16;
    static constexpr int kMaxBufferSamples = 192000;

    struct Grain
    {
        bool active{false};
        float readPos{0.0f};
        int length{0};
        int age{0};
        float pitchRatio{1.0f};
        float pan{0.5f};
        float gain{0.0f};
    };

    void spawnGrain() noexcept;

    double sampleRate_{48000.0};
    std::array<float, kMaxBufferSamples> ringL_{};
    std::array<float, kMaxBufferSamples> ringR_{};
    std::array<Grain, kMaxGrains> grains_{};
    int bufferSize_{1};
    int writePos_{0};
    int nextGrainIndex_{0};
    int spawnCounter_{0};
    float grainSize_{0.5f};
    float density_{0.5f};
    float feedback_{0.3f};
    float pitch_{0.5f};
    float mix_{0.4f};
};

class ResonatorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::resonator; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspResonator core_{};
};

class ShimmerDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::shimmer_delay; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspShimmerDelay core_{};
};

class SolinaEnsembleModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::solina_ensemble; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspSolinaEnsemble core_{};
};

class VocoderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vocoder; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::dsp::DspVocoderBank<32> core_{};
    float attackSec_{0.01f};
    float releaseSec_{0.05f};
    float minHz_{100.0f};
    float maxHz_{15000.0f};
};

class DriftHubModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::drift_hub; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kOutputs = 5;

    float nextRandom() noexcept;

    double sampleRate_{48000.0};
    std::uint32_t rngState_{1u};
    std::array<float, kOutputs> phase_{};
    std::array<float, kOutputs> target_{};
    std::array<float, kOutputs> value_{};
    float voiceDrift_{0.25f};
    float paramDrift_{0.25f};
    float driftRate_{0.3f};
    float slewCoeff_{0.001f};
};

} // namespace abd::axmod::dsp
