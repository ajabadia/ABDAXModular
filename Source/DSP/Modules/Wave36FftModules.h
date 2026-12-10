#pragma once

#include "Core/IModuleDsp.h"
#include <array>
#include <cstdint>

namespace abd::axmod::dsp
{

class RfftModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rfft; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxFft = 512;
    std::uint32_t fftSize_{64};
    std::uint32_t pos_{0};
    std::array<float, kMaxFft> inBuf_{};
    std::array<float, kMaxFft> outRe_{};
    std::array<float, kMaxFft> outIm_{};
};

class RifftModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rifft; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxFft = 512;
    std::uint32_t fftSize_{64};
    bool normalize_{false};
    std::uint32_t pos_{0};
    std::array<float, kMaxFft> inRe_{};
    std::array<float, kMaxFft> inIm_{};
    std::array<float, kMaxFft> outBuf_{};
};

class FftComplexModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::fft_complex; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxFft = 512;
    std::uint32_t fftSize_{64};
    std::uint32_t pos_{0};
    std::array<float, kMaxFft> inRe_{};
    std::array<float, kMaxFft> inIm_{};
    std::array<float, kMaxFft> outRe_{};
    std::array<float, kMaxFft> outIm_{};
};

class IfftComplexModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::ifft_complex; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kMaxFft = 512;
    std::uint32_t fftSize_{64};
    bool normalize_{false};
    std::uint32_t pos_{0};
    std::array<float, kMaxFft> inRe_{};
    std::array<float, kMaxFft> inIm_{};
    std::array<float, kMaxFft> outRe_{};
    std::array<float, kMaxFft> outIm_{};
};

class FftFilterModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::fft_filter; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kFftSize = 256;
    static constexpr std::uint32_t kHop = 128;
    int mode_{0};
    float cutoff_{0.5f};
    float width_{0.25f};
    float tilt_{0.0f};
    float mix_{1.0f};
    std::uint32_t hopPos_{0};
    std::array<float, kFftSize> hann_{};
    std::array<float, kFftSize> inRing_{};
    std::array<float, kFftSize> outAccum_{};
    std::array<float, kFftSize> fftRe_{};
    std::array<float, kFftSize> fftIm_{};
};

} // namespace abd::axmod::dsp
