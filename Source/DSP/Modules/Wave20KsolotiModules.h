#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 20: two logic gates, a toggle
// flip-flop, a one-sample impulse, AD and two-stage envelopes, a seven-voice square
// stack, a downsampler, an eight-way mux and a stereo lowpass. Fixed arrays only, no
// heap inside process().

// Port of logic/and 2: gate that only opens with both inputs high.
class GateAndModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::gate_and; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of logic/xor 2: gate that opens when exactly one input is high.
class GateXorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::gate_xor; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of logic/flipflop toggle: TRIG toggles the bit, SET and RESET force it.
class ToggleFfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::toggle_ff; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> state_{};
    std::array<float, kMaxPolyVoices> prevTrig_{};
};

// Port of pulse/dirac: one-sample click on every rising trigger edge.
class ImpulseModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::impulse; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> prevTrig_{};
};

// Port of env/ad: linear attack and exponential decay fired by a trigger.
class EnvAdModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_ad; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> value_{};
    std::array<float, kMaxPolyVoices> prevTrig_{};
    std::array<bool, kMaxPolyVoices> attacking_{};
    double sampleRate_{48000.0};
    float attack_{0.01f};
    float decay_{0.3f};
};

// Port of env/line 2: two-segment function generator with a phase output.
class EnvLine2Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_line2; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    enum class Stage : std::uint8_t { idle, segmentA, segmentB, hold };

    std::array<Stage, kMaxPolyVoices> stage_{};
    std::array<float, kMaxPolyVoices> value_{};
    std::array<float, kMaxPolyVoices> progress_{};
    std::array<float, kMaxPolyVoices> prevTrig_{};
    double sampleRate_{48000.0};
    float level0_{0.0f};
    float level1_{1.0f};
    float level2_{0.0f};
    float timeA_{0.05f};
    float timeB_{0.2f};
};

// Port of osc/supersquare: seven detuned band-limited squares.
class SuperSquareModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::supersquare; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<double, 7>, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float semitones_{0.0f};
};

// Port of jho/filter/downsample: hold both inputs on a slower grid.
class BitcrusherModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bitcrusher; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> held_{};
    std::array<float, kMaxPolyVoices> phase_{};
    float rate_{1.0f};
    int bits_{24};
};

// Port of mux/mux 8: eight-way selector driven by the SELECT inlet.
class Mux8Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mux8; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of jho/filter/lp x2: tapped stereo 12 dB lowpass with optional 2x oversampling.
class StereoLpModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::stereo_lp; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<std::array<float, 2>, 2>, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float cutoff_{0.0f};
    float resonance_{0.3f};
    float oversample_{0.0f};
};

} // namespace abd::axmod::dsp
