#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wave 27: Mutable Instruments Braids / Rings objects from axoloti-factory.
// JUCE-free, float-only, fixed state per voice, no heap inside process().

// Port of osc/brds/sawswarm: seven detuned saws through a high-pass SVF.
class BrdsSawswarmModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_sawswarm; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kPartials = 7;

    struct VoiceState
    {
        std::array<double, kPartials> phase{};
        float low{0.0f};
        float band{0.0f};
        float prevSync{0.0f};
        float prevStrike{0.0f};
        std::uint32_t rng{0x9E3779B9u};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of osc/brds/vosim: two sine formants windowed by a bell envelope.
class BrdsVosimModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_vosim; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct VoiceState
    {
        double phase{0.0};
        std::array<double, 2> formant{};
        float prevSync{0.0f};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of osc/brds/fm: two-operator phase modulation with ratio and index.
class BrdsFmModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_fm; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct VoiceState
    {
        double carrier{0.0};
        double modulator{0.0};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of osc/brds/feedbackfm: phase-modulated sine whose output feeds back
// into the modulator phase, as in Braids' RenderFeedbackFm.
class BrdsFeedbackFmModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_feedbackfm; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct VoiceState
    {
        double carrier{0.0};
        double modulator{0.0};
        float previous{0.0f};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of osc/brds/plucked: Karplus-Strong string excited by STRIKE.
class BrdsPluckedModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_plucked; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kStrings = 3;
    static constexpr std::uint32_t kLineSize = 1024;

    // One Karplus-Strong string as in Braids: a circular line swept by a
    // fractional cursor, with pairwise averaging (oversampling) and loss.
    struct StringState
    {
        std::array<float, kLineSize> line{};
        std::uint32_t size{kLineSize};
        std::uint32_t mask{kLineSize - 1};
        std::uint32_t shift{0};
        std::uint32_t write{0};
        std::uint32_t initRemaining{0};
        std::uint32_t rng{0x2545F491u};
        double pos{0.0};
        double delaySamples{184.0};
        double minDelaySamples{184.0};
        bool active{false};
    };

    struct VoiceState
    {
        std::array<StringState, kStrings> strings{};
        std::uint32_t activeString{0};
        float prevStrike{0.0f};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of osc/brds/struckbell: eleven inharmonic partials excited by STRIKE.
class BrdsStruckBellModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_struckbell; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kPartials = 11;

    struct VoiceState
    {
        std::array<double, kPartials> phase{};
        std::array<float, kPartials> amp{};
        std::array<double, kPartials> increment{};
        float prevStrike{0.0f};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
    float timbre_{64.0f};
    float color_{32.0f};
};

// Port of fx/rngs/reverb: Dattorro/Griesinger stereo reverb with fixed delays.
class RngsReverbModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rngs_reverb; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kNumLines = 10;
    static constexpr std::uint32_t kMaxDelay = 6312;

    struct DelayLine
    {
        std::array<float, kMaxDelay> buffer{};
        std::uint32_t size{1};
        std::uint32_t pos{0};
    };

    float allpass(DelayLine& line, float input, float gain) noexcept;
    float readDelay(const DelayLine& line, std::uint32_t samples) const noexcept;

    std::array<DelayLine, kNumLines> lines_{};
    double sampleRate_{48000.0};
    float amount_{0.5f};
    float time_{0.5f};
    float diffusion_{0.5f};
    float gain_{0.5f};
    float lowpass_{0.5f};
    float lp1_{0.0f};
    float lp2_{0.0f};
};

} // namespace abd::axmod::dsp
