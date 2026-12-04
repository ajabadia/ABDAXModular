#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstddef>
#include <cstdint>

namespace abd::axmod::dsp {

// Port of Axoloti osc/brds/saw: a band-limited Braids-style saw with 1V/oct
// pitch and no external state.
class BrdsSawModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_saw; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float pitchSemitones_{0.0f};
};

// Port of Axoloti filter/convolution. ABDM has no table module, so the
// impulse response is generated deterministically from length/decay instead
// of reading an external table. State is fixed per voice.
class ConvolutionModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::convolution; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::size_t kMaxIrLength = 1024;
    void rebuildImpulse() noexcept;

    std::array<float, kMaxIrLength> impulse_{};
    std::array<std::array<float, kMaxIrLength>, kMaxPolyVoices> history_{};
    std::array<std::uint32_t, kMaxPolyVoices> writeIndex_{};
    double sampleRate_{48000.0};
    int length_{512};
    float decay_{0.6f};
    float attenuationGain_{1.0f};
    std::uint32_t lastChannels_{1};
};

} // namespace abd::axmod::dsp
