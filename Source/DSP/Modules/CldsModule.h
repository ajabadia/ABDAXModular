#pragma once
#include "Core/IModuleDsp.h"
#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class CldsModule final : public IModuleDsp {
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::clds; }
    void prepare(double sampleRate, std::uint32_t) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
private:
    static constexpr std::uint32_t kBuf = 16384;
    struct Voice {
        std::array<float, kBuf> bufL{};
        std::array<float, kBuf> bufR{};
        std::uint32_t wr{0};
        float phase{0.0f};
        float lpL{0.0f};
        float lpR{0.0f};
        float env{0.0f};
        bool prevTrig{false};
        std::uint32_t rng{1u};
    };
    std::array<Voice, kMaxPolyVoices> v_{};
    double sr_{48000.0};
    float position_{64.0f}, size_{64.0f}, pitch_{0.0f}, density_{64.0f}, texture_{64.0f};
    float mix_{64.0f}, spread_{32.0f}, feedback_{16.0f}, reverb_{32.0f};
    int playmode_{0}; bool mono_{false}, lofi_{false}, silence_{false}, bypass_{false};
};

} // namespace abd::axmod::dsp
