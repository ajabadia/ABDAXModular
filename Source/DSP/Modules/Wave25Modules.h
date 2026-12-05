#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Desktop-only modules added in wave 25: a clock multiplier, a precise CV adder,
// a peak hold, a mid/side stereo widener, a ping-pong delay and an octave switch.
// Fixed arrays only, no heap inside process().

// Multiplies an incoming clock by an integer factor, with swing on the spacing.
class ClockMultiplierModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::clock_multiplier; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float delayUntilNextPulse() const noexcept;

    double sampleRate_{48000.0};
    int mult_{2};
    float swing_{0.5f};
    float step_{12000.0f};
    float countdown_{-1.0f};
    float pulseLeft_{0.0f};
    float counter_{0.0f};
    int emitted_{0};
    bool prevClock_{false};
    bool prevReset_{false};
};

// Sums three CVs with per-input gain plus a fixed offset.
class PrecisionAdderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::precision_adder; }
    void prepare(double, std::uint32_t) noexcept override { reset(); }
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float gainA_{0.5f};
    float gainB_{0.5f};
    float gainC_{0.5f};
    float offset_{0.0f};
};

// Tracks the maximum of a CV, falling with `decay` and cutting below `threshold`.
class PeakHoldModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::peak_hold; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float decay_{0.5f};
    float threshold_{0.05f};
    float peak_{0.0f};
};

// Mid/side widener with bass mono fold-down and output level trim.
class StereoWidthModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::stereo_width; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float width_{1.0f};
    float bassMono_{0.0f};
    float level_{1.0f};
    float sideLow_{0.0f};
};

// Stereo delay that bounces the tail between channels.
class PingPongDelayModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ping_pong_delay; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxDelay = 32768;

    float readTap(const std::array<float, kMaxDelay>& line, float delaySamples) const noexcept;

    double sampleRate_{48000.0};
    float time_{0.3f};
    float feedback_{0.4f};
    float mix_{0.3f};
    float tone_{0.6f};
    std::array<float, kMaxDelay> lineL_{};
    std::array<float, kMaxDelay> lineR_{};
    std::uint32_t write_{0};
    float dampL_{0.0f};
    float dampR_{0.0f};
};

// Shifts a 1V/oct CV by whole octaves chosen on panel and from a CV.
class OctaveSwitchModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::octave_switch; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    int up_{1};
    int down_{0};
    float smooth_{0.0f};
    float current_{0.0f};
    bool primed_{false};
};

} // namespace abd::axmod::dsp
