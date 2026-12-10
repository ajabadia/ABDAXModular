#pragma once

#include "Core/IModuleDsp.h"
#include "DspCore/DspMoogLadder.h"
#include "SynthCore/ADSREnvelope.h"
#include "SynthCore/LFO.h"
#include "SynthCore/LinearSmoother.h"
#include "SynthCore/OscPolyBlep.h"

#include <array>
#include <atomic>
#include <cstdint>
#include <memory>

namespace abd::axmod::dsp {

class MidiCvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::midi_cv; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    void noteOn(int midiNote, float velocity01) noexcept;
    void noteOff(int midiNote) noexcept;
    void setPitchBend(float normalizedMinus1To1) noexcept { pitchBend_ = normalizedMinus1To1; }
    void setModWheel(float normalized0To1) noexcept { modWheel_ = normalized0To1; }

    [[nodiscard]] int activeVoiceCount() const noexcept;

private:
    struct Voice
    {
        int note{-1};
        float velocity{0.0f};
        bool gate{false};
        bool trigger{false};
        std::uint32_t age{0};
    };

    void setVoiceCount(int voices) noexcept;
    void noteOnPolyphonic(int midiNote, float velocity01) noexcept;
    void noteOffPolyphonic(int midiNote) noexcept;
    int findVoiceForNote(int midiNote) const noexcept;
    int findFreeVoice() const noexcept;
    int findOldestVoice() const noexcept;

    float bendRangeSemitones_{2.0f};
    int lastNote_{60};
    float velocity_{0.0f};
    bool gateHigh_{false};
    bool pendingTrigger_{false};
    float pitchBend_{0.0f};
    float modWheel_{0.0f};

    std::array<Voice, kMaxPolyVoices> voices_{};
    int voiceCount_{1};
    std::uint32_t voiceAge_{0};
};

class VcoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vco; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::synth::OscPolyBlep, kMaxPolyVoices> osc_{};
    std::array<abd::synth::OscPolyBlep, kMaxPolyVoices> subOsc_{};
    abd::synth::LinearSmoother<float> pwSmoother_{0.5f};
    std::array<float, kMaxPolyVoices> prevGate_{};
    std::uint32_t lastChannels_{1};
    int waveform_{2}; // Saw
    float coarseSemitones_{0.0f};
    float fineCents_{0.0f};
    float pulseWidth_{0.5f};
    float fmAmount_{0.0f};
};

class VcfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vcf; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::dsp::MoogLadderVCF, kMaxPolyVoices> ladder_{};
    abd::synth::LinearSmoother<float> cutoffSmoother_{800.0f};
    std::uint32_t lastChannels_{1};
    float cutoffHz_{800.0f};
    int mode_{0}; // 0=LP24, 1=LP12, 2=BP, 3=HP
    float resonance_{0.2f};
    float drive_{0.0f};
    float keytrack_{0.0f};
    float cvAmount_{1.0f};
};

class VcaModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vca; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LinearSmoother<float> gainSmoother_{0.8f};
    float gain_{0.8f};
    float cvAmount_{1.0f};
    int curve_{0}; // 0=Linear, 1=Exponential
};

class AdsrModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::adsr; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::synth::ADSREnvelope, kMaxPolyVoices> env_{};
    std::array<float, kMaxPolyVoices> prevGate_{};
    std::array<float, kMaxPolyVoices> prevRetrig_{};
    // Ultimo CV aplicado por voz: el refresco de tiempos solo recalcula cuando cambia.
    std::array<std::array<float, 4>, kMaxPolyVoices> cvCache_{};
    std::array<bool, kMaxPolyVoices> cvValid_{};
    // Un mando movido marca las voces para reaplicar, incluidas las inactivas.
    std::array<bool, kMaxPolyVoices> timesDirty_{};
    std::uint32_t lastChannels_{1};
    float attackSec_{0.01f};
    float decaySec_{0.3f};
    float sustain_{0.7f};
    float releaseSec_{0.4f};

    void applyTimes(std::size_t channel, float attackCv, float decayCv, float sustainCv, float releaseCv) noexcept;
};

class LfoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::lfo; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LFO lfo_{};
    float rateHz_{1.0f};
    float sampleRate_{48000.0f};
    float pw_{0.5f};
    float pwPhase_{0.0f};
    int waveform_{2};
    bool bipolar_{true};
    float prevReset_{0.0f};
};

class MixerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mixer; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<abd::synth::LinearSmoother<float>, 5> smoothers_{
        abd::synth::LinearSmoother<float>(0.5f),
        abd::synth::LinearSmoother<float>(0.5f),
        abd::synth::LinearSmoother<float>(0.5f),
        abd::synth::LinearSmoother<float>(0.5f),
        abd::synth::LinearSmoother<float>(0.8f),
    };
    std::array<float, 4> gains_{0.5f, 0.5f, 0.5f, 0.5f};
    float master_{0.8f};
    bool dcCoupled_{false};
    float dcR_{0.9993f};
    std::array<float, kMaxPolyVoices> dcXPrev_{};
    std::array<float, kMaxPolyVoices> dcYPrev_{};
};

class VuScopeModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vu_scope; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    [[nodiscard]] float peakRms() const noexcept { return lastRms_.load(std::memory_order_relaxed); }
    [[nodiscard]] bool clipped() const noexcept { return clipped_.load(std::memory_order_relaxed); }
    std::size_t readScope(float* dst, std::size_t maxSamples) noexcept;

private:
    static constexpr std::size_t kScopeRingCap = 1024;
    static constexpr std::size_t kScopeRingMask = kScopeRingCap - 1;

    float gain_{1.0f};
    std::array<float, kScopeRingCap> ring_{};
    std::atomic<std::size_t> writeIdx_{0};
    std::atomic<std::size_t> readIdx_{0};
    std::atomic<float> lastRms_{0.0f};
    std::atomic<bool> clipped_{false};
};

class AudioInModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_in; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LinearSmoother<float> gainSmoother_{1.0f};
    float gain_{1.0f};
};

class AudioOutModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_out; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LinearSmoother<float> levelSmoother_{0.8f};
    float level_{0.8f};
    float pan_{0.0f};
};

class AudioIn8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_in_8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LinearSmoother<float> gainSmoother_{1.0f};
    float gain_{1.0f};
};

class AudioOut8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_out_8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    abd::synth::LinearSmoother<float> levelSmoother_{0.8f};
    float level_{0.8f};
    bool limiter_{true};
};

class ClockSyncModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::clock_sync; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float bpm_{120.0f};
    int divIndex_{2}; // 1/4
    bool syncToHost_{true};
    double phase_{0.0};
    bool prevPlaying_{false};
    bool prevReset_{false};
};

[[nodiscard]] std::shared_ptr<IModuleDsp> createWave1Module(spec::ModuleId id);

} // namespace abd::axmod::dsp
