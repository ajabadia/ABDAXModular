#pragma once
#include "Core/IModuleDsp.h"
#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class RngsChorusModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rngs_chorus; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    static constexpr std::uint32_t kBuf = 4096;
    std::array<float,kBuf> dL_{}; std::array<float,kBuf> dR_{};
    std::uint32_t wr_{0}; double sr_{48000.0}; float ph_{0.0f}; float amount_{32.0f}; float depth_{32.0f};
};

class RngsEnsembleModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rngs_ensemble; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    static constexpr std::uint32_t kBuf = 4096;
    std::array<float,kBuf> dL_{}; std::array<float,kBuf> dR_{};
    std::uint32_t wr_{0}; double sr_{48000.0}; float ph1_{0.0f}; float ph2_{0.33f}; float ph3_{0.66f};
    float amount_{48.0f}; float depth_{48.0f};
};

class TiarFoldModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tiar_fold; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    float gain_{32.0f};
};

class TiarLphp1Module final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::tiar_lphp1; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    double sr_{48000.0}; std::array<float,kMaxPolyVoices> lp_{}; float pitch_{0.0f};
};

class DrjGlideFastModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::drj_glide_fast; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    double sr_{48000.0}; std::array<float,kMaxPolyVoices> cur_{}; float time_{-16.0f};
};

class DrjSinPhBModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::drj_sin_ph_b; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    double sr_{48000.0}; std::array<float,kMaxPolyVoices> phase_{}; std::array<bool,kMaxPolyVoices> prevReset_{}; float pitch_{-16.0f};
};

} // namespace abd::axmod::dsp