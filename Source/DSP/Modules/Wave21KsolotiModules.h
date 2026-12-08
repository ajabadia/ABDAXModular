#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of the portable Ksoloti objects added in wave 21: a bandpass, a highpass,
// a stereo parametric EQ, a phasor ramp, a gated AHD envelope, an OR gate, eight
// stored voltages, a Hann window, a phase-modulated sine and a note-to-frequency
// converter. Fixed arrays only, no heap inside process().

// Port of filter/bp m: 12 dB bandpass with cutoff and resonance CV.
class BandpassModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::bandpass; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<float, 2>, kMaxPolyVoices> ic_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float resonance_{0.3f};
};

// Port of filter/hp m: 12 dB highpass with cutoff and resonance CV.
class HighpassModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::highpass; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<float, 2>, kMaxPolyVoices> ic_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float resonance_{0.2f};
};

// Port of jho/filter/para x2: one peaking band shared by two channels.
class ParaEqModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::para_eq; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<std::array<std::array<float, 2>, 2>, kMaxPolyVoices> z_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
    float resonance_{0.3f};
    float gain_{0.0f};
    float doubleFreq_{0.0f};
    float enabled_{1.0f};
    std::array<float, 5> coefs_{1.0f, 0.0f, 0.0f, 0.0f, 0.0f};
    bool bypass_{false};
};

// Port of osc/phasor: a 0..1 ramp whose increment accepts extra frequency CV.
class PhasorModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::phasor; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float pitch_{0.0f};
};

// Port of env/ahd lin m: attack while the gate is high, hold on top, decay after.
class EnvAhdModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::env_ahd; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, kMaxPolyVoices> value_{};
    std::array<float, kMaxPolyVoices> holdRemaining_{};
    double sampleRate_{48000.0};
    float attack_{0.02f};
    float hold_{0.0f};
    float decay_{0.4f};
};

// Port of logic/or 2: the output opens while either input stays high.
class GateOrModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::gate_or; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of sel/sel dial 8: eight stored voltages picked by the SELECT inlet.
class CvScenesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::cv_scenes; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 8> scenes_{};
};

// Port of math/window: a raised-cosine window over the 0..1 phase.
class WindowShapeModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::window_shape; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Port of osc/sine lin: sine with a linear frequency control, a phase inlet and a hard sync
// inlet that restarts the cycle on every rising edge.
class PmSineModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::pm_sine; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> prevSync_{};
    double sampleRate_{48000.0};
    float frequency_{0.01f};
};

// Port of conv/mtof: turns a chromatic note into a normalized frequency.
class NoteToHzModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::note_to_hz; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
};

} // namespace abd::axmod::dsp
