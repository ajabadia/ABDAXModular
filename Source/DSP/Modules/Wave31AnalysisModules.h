#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <atomic>
#include <cstdint>

namespace abd::axmod::dsp {

struct TunerTelemetry {
    float freqHz{0.0f};
    float cents{0.0f};
    std::int32_t midiNote{-1};
    bool active{false};
};

class TunerModule final : public IModuleDsp {
public:
    TunerModule() noexcept = default;
    ~TunerModule() override = default;

    spec::ModuleId id() const noexcept override { return spec::ModuleId::tuner; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    TunerTelemetry readTelemetry() const noexcept;

private:
    static constexpr std::size_t kWindowSize = 2048;

    double sampleRate_{48000.0};
    float refA4_{440.0f};
    std::array<float, kWindowSize> ring_{};
    std::size_t writePos_{0};
    std::uint32_t samplesSinceAnalysis_{0};

    std::atomic<float> freqHz_{0.0f};
    std::atomic<float> cents_{0.0f};
    std::atomic<std::int32_t> midiNote_{-1};
    std::atomic<bool> active_{false};

    void analyze() noexcept;
};

struct CvMeterTelemetry {
    float currentV{0.0f};
    float minV{0.0f};
    float maxV{0.0f};
    float peakToPeakV{0.0f};
    std::int32_t mode{0};
};

class CvMeterModule final : public IModuleDsp {
public:
    CvMeterModule() noexcept = default;
    ~CvMeterModule() override = default;

    spec::ModuleId id() const noexcept override { return spec::ModuleId::cv_meter; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    CvMeterTelemetry readTelemetry() const noexcept;

private:
    double sampleRate_{48000.0};
    std::atomic<std::int32_t> mode_{0};
    std::atomic<float> currentV_{0.0f};
    std::atomic<float> minV_{0.0f};
    std::atomic<float> maxV_{0.0f};
    std::atomic<float> peakToPeakV_{0.0f};

    float blockMin_{0.0f};
    float blockMax_{0.0f};
    std::uint32_t decayCounter_{0};
};

class DualScopeModule final : public IModuleDsp {
public:
    static constexpr std::size_t kRingSize = 512;
    DualScopeModule() noexcept = default;
    ~DualScopeModule() override = default;

    spec::ModuleId id() const noexcept override { return spec::ModuleId::dual_scope; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    std::size_t readDualScope(float* dstA, float* dstB, std::size_t maxSamples, int& outMode, float& outGain) const noexcept;

private:
    std::array<float, kRingSize> ringA_{};
    std::array<float, kRingSize> ringB_{};
    std::atomic<std::size_t> writePos_{0};
    std::atomic<int> mode_{0};
    std::atomic<float> gain_{1.0f};
};

class FftAnalyzerModule final : public IModuleDsp {
public:
    static constexpr std::size_t kRingSize = 512;
    FftAnalyzerModule() noexcept = default;
    ~FftAnalyzerModule() override = default;

    spec::ModuleId id() const noexcept override { return spec::ModuleId::fft_analyzer; }
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    std::size_t readFftSamples(float* dst, std::size_t maxSamples, float& outGain) const noexcept;

private:
    std::array<float, kRingSize> ring_{};
    std::atomic<std::size_t> writePos_{0};
    std::atomic<float> gain_{1.0f};
};

} // namespace abd::axmod::dsp
