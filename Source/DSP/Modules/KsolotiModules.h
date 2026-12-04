#pragma once

#include "Core/IModuleDsp.h"
#include "Core/Routing.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Port of midi/out/note: converts V/oct, gate, velocity and a control voltage
// into outgoing MIDI events. Events are pushed to the fixed RT queue exposed
// through ProcessContext::midiOut.
class MidiOutModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::midi_out; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    void setOutputRoute(std::uint64_t portHash, std::uint16_t channel, std::uint32_t instanceKey = 0) noexcept
    {
        routePortHash_ = portHash;
        routeChannel_ = channel;
        instanceKey_ = instanceKey;
    }

private:
    void emit(const ProcessContext& ctx,
              MidiEvent::Kind kind,
              int note,
              int controller,
              float value,
              std::uint32_t voice) noexcept;
    [[nodiscard]] std::uint16_t effectiveChannel() const noexcept
    {
        return routeChannel_ != 0 ? routeChannel_ : channelParam_;
    }

    std::array<bool, kMaxPolyVoices> gateHigh_{};
    std::array<int, kMaxPolyVoices> lastNote_{};
    std::array<float, kMaxPolyVoices> lastCc_{};
    std::uint16_t channelParam_{1};
    std::uint16_t routeChannel_{0};
    std::uint64_t routePortHash_{0};
    std::uint32_t instanceKey_{0};
    int ccNumber_{1};
};

// Port of azaxo/osc/brds/wavetables: additive wavetable banks with mip levels,
// linear table interpolation and a fractional bank crossfade.
class WavetableOscModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::wavetable_osc; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::size_t kTableSize = 1024;
    static constexpr std::size_t kBankCount = 4;
    static constexpr std::size_t kMipCount = 9;
    static constexpr int kMaxHarmonics = 256;

    void buildTables() noexcept;
    [[nodiscard]] static float harmonicAmp(std::size_t bank, int harmonic) noexcept;
    [[nodiscard]] float readTable(std::size_t bank, std::size_t mip, double phase) const noexcept;

    std::array<std::array<std::array<float, kTableSize>, kMipCount>, kBankCount> tables_{};
    std::array<double, kMaxPolyVoices> phase_{};
    double sampleRate_{48000.0};
    float coarseSemitones_{0.0f};
    float bank_{0.0f};
    float timbre_{1.0f};
};

// Port of tiar/osc/PM/SelfPM: phase accumulator with bounded self phase
// modulation, 2x oversampled and decimated for alias control.
class TiarSelfPmModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tiar_selfpm; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> lastOut_{};
    double sampleRate_{48000.0};
    float coarseSemitones_{0.0f};
    float feedback_{0.0f};
};

// Port of drj/lfo/multi_wave: resetable multi-shape LFO with phase modulation.
class DrjMultiLfoModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::drj_multi_lfo; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    [[nodiscard]] float nextRandom() noexcept;
    [[nodiscard]] static float shapeValue(int shape, double phase, float held) noexcept;

    std::array<double, kMaxPolyVoices> phase_{};
    std::array<float, kMaxPolyVoices> held_{};
    std::array<float, kMaxPolyVoices> prevReset_{};
    double sampleRate_{48000.0};
    float rateHz_{1.0f};
    float phaseOffset_{0.0f};
    int shape_{0};
    std::uint32_t rngState_{0x9e3779b9u};
};

} // namespace abd::axmod::dsp
