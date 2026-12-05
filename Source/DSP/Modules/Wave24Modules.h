#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Desktop-only modules added in wave 24: a constant CV source, an analog drum
// voice, a multi-algorithm macro oscillator, a spread ladder filter, a modal
// physical bar and an analog kick with polynomial saturation. Fixed arrays
// only, no heap inside process().

// A hand-dialled voltage, bipolar or unipolar.
class ConstCvModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::const_cv; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float value_{0.0f};
    int mode_{0};
};

// Membrane + noise percussion: kick, tom, snare or clap from one voice.
class DrumSynthModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::drum_synth; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float mTune_{0.0f};
    float sTune_{0.0f};
    float mDecay_{0.45f};
    float sDecay_{0.3f};
    float mix_{0.25f};
    std::array<float, kMaxPolyVoices> memPhase_{};
    std::array<float, kMaxPolyVoices> memEnv_{};
    std::array<float, kMaxPolyVoices> noiseEnv_{};
    std::array<float, kMaxPolyVoices> pitchEnv_{};
    std::array<float, kMaxPolyVoices> noiseHp_{};
    std::array<float, kMaxPolyVoices> noisePrev_{};
    std::array<std::uint32_t, kMaxPolyVoices> rng_{};
    std::array<bool, kMaxPolyVoices> prevTrig_{};
};

// Macro oscillator: continuous waveform morph, internal PM and harmonic tilt.
class BraidsMacroModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::braids_macro; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float timbre_{0.4f};
    float color_{0.5f};
    float shape_{0.35f};
    std::array<float, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> fmPhase_{};
    std::array<float, kMaxPolyVoices> tilt_{};
};

// Four-pole ladder whose stage cutoffs fan out with `spread`.
class MultiladderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::multiladder; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float cutoff_{0.5f};
    float spread_{0.2f};
    float resonance_{0.25f};
    std::array<std::array<float, 4>, kMaxPolyVoices> stages_{};
    std::array<float, kMaxPolyVoices> feedback_{};
};

// Modal bar: four inharmonic partials excited by a noise burst.
class PhysicalBarModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::physical_bar; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::size_t kModes = 4;

    double sampleRate_{48000.0};
    float tune_{0.0f};
    float damping_{0.4f};
    float decay_{0.65f};
    int material_{0};
    std::array<std::array<float, kModes>, kMaxPolyVoices> phase_{};
    std::array<std::array<float, kModes>, kMaxPolyVoices> amp_{};
    std::array<std::uint32_t, kMaxPolyVoices> rng_{};
    std::array<bool, kMaxPolyVoices> prevTrig_{};
};

// Analog kick: pitch-dropping sine into a polynomial saturator.
class AnaKickModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ana_kick; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float tune_{0.0f};
    float decay_{0.45f};
    float punch_{0.5f};
    float drive_{0.35f};
    float sat_{0.4f};
    std::array<float, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> amp_{};
    std::array<float, kMaxPolyVoices> pitchEnv_{};
    std::array<bool, kMaxPolyVoices> prevTrig_{};
};

} // namespace abd::axmod::dsp
