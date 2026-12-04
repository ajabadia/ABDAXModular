#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Ports of portable Ksoloti objects that were still missing from the rack:
// supersaw, quadrature sine, Schmitt trigger, multimode SVF and hard-sync saw.
// Everything runs on fixed arrays so process() never touches the heap.

// Port of osc/supersaw: seven detuned saws around one tuned centre.
class SupersawModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::supersaw; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr int kSaws = 7;

    std::array<std::array<double, kSaws>, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float coarseSemitones_{0.0f};
    float detune_{0.25f};
};

// Port of drj/osc/quad_sine: sine with outputs at 0, 90, 180 and 270 degrees.
class QuadSineModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::quad_sine; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float coarseSemitones_{0.0f};
};

// Port of dist/schmitttrigger: hysteresis comparator that turns slow or noisy
// CV into clean +1 / -1 gates.
class SchmittTriggerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::schmitt_trigger; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<bool, kMaxPolyVoices> high_{};
    float hysteresis_{0.1f};
};

// Port of filter/multimode svf m: 12 dB state-variable filter with simultaneous
// low-pass, band-pass and high-pass outputs and CV over cutoff and resonance.
class MultimodeSvfModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::multimode_svf; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> ic1_{};
    std::array<double, kMaxPolyVoices> ic2_{};
    double sampleRate_{48000.0};
    float cutoff_{0.5f};
    float resonance_{0.2f};
};

// Port of osc/saw sync: saw whose phase restarts on every rising edge of SYNC.
class SyncSawModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::sync_saw; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> prevSync_{};
    double sampleRate_{48000.0};
    float coarseSemitones_{0.0f};
};

} // namespace abd::axmod::dsp
