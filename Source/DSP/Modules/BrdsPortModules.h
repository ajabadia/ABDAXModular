#pragma once
#include "Core/IModuleDsp.h"
#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class BrdsCsawModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_csaw; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; double phase2{0.0}; float lp{0.0f}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

class BrdsVowelModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_vowel; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; float y1a{0.0f}, y2a{0.0f}, y1b{0.0f}, y2b{0.0f}; float prevSync{0.0f}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

class BrdsWavetablesModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_wavetables; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

class BrdsBlownModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_blown; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; float env{0.0f}; float lp{0.0f}; float prevStrike{0.0f}; std::uint32_t rng{1u}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

class BrdsBowedModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_bowed; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; float env{0.0f}; float lp{0.0f}; float prevStrike{0.0f}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

class BrdsFlutedModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::brds_fluted; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    struct Voice { double phase{0.0}; float env{0.0f}; float lp{0.0f}; float prevStrike{0.0f}; std::uint32_t rng{2u}; };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0}; float semi_{0.0f}; float timbre_{64.0f}; float color_{32.0f};
};

} // namespace abd::axmod::dsp
