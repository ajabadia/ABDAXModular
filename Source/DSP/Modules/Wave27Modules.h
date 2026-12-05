#pragma once

#include "Core/IModuleDsp.h"
#include "Core/Polyphony.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Nord Modular G1 completion wave: vocal_filter, pattern_gen, partial_gen,
// filter_bank, note_detect and keyb_split. JUCE-free, float-only, zero-alloc.

class VocalFilterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vocal_filter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    int vowelL_{0};
    int vowelM_{2};
    int vowelR_{4};
    float inGain_{1.0f};
    float vowelSel_{0.5f};
    float vowelMod_{0.0f};
    float freq_{1.0f};
    float freqMod_{0.0f};
    float reso_{0.5f};

    struct BandState
    {
        float ic1eq{0.0f};
        float ic2eq{0.0f};
    };
    std::array<std::array<BandState, 3>, kMaxPolyVoices> state_{};
};

class PatternGenModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pattern_gen; }
    void prepare(double, std::uint32_t) noexcept override { reset(); }
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int pattern_{16};
    int bank_{0};
    float lowDelta_{0.5f};
    float step_{1.0f};
    bool mono_{false};
    std::array<std::uint32_t, kMaxPolyVoices> lfsr_{};
    std::array<std::uint32_t, kMaxPolyVoices> stepCount_{};
    std::array<float, kMaxPolyVoices> held_{};
    std::array<bool, kMaxPolyVoices> prevClock_{};
    std::array<bool, kMaxPolyVoices> prevReset_{};
};

class PartialGenModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::partial_gen; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float octaveOffset_{0.0f};
};

class FilterBankModule final : public IModuleDsp
{
public:
    static constexpr int kBands = 14;
    spec::ModuleId id() const noexcept override { return spec::ModuleId::filter_bank; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    std::array<float, kBands> gains_{1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f,
                                      1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f, 1.0f};
    bool bypass_{false};
    struct BandState
    {
        float ic1eq{0.0f};
        float ic2eq{0.0f};
    };
    std::array<std::array<BandState, kBands>, kMaxPolyVoices> state_{};
};

class NoteDetectModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::note_detect; }
    void prepare(double, std::uint32_t) noexcept override { reset(); }
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int targetNote_{60};
    std::array<bool, kMaxPolyVoices> prevMatch_{};
    std::array<float, kMaxPolyVoices> lastVel_{};
    std::array<float, kMaxPolyVoices> relVel_{};
};

class KeybSplitModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::keyb_split; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int lower_{0};
    int upper_{127};
};

} // namespace abd::axmod::dsp
