#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

class MiBeadsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_beads; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kBufSize = 16384;
    struct Grain { float pos{0.0f}; float age{0.0f}; float dur{1.0f}; float rate{1.0f}; float amp{0.0f}; };
    struct Voice {
        std::array<float, kBufSize> bufL{};
        std::array<float, kBufSize> bufR{};
        std::uint32_t write{0};
        std::array<Grain, 8> grains{};
        float phase{0.0f};
        float densityAcc{0.0f};
        bool prevTrig{false};
        bool prevFreeze{false};
        std::uint32_t rng{1u};
    };
    std::array<Voice, kMaxPolyVoices> voices_{};
    float sampleRate_{48000.0f};
    int mode_{0};
    float time_{0.35f};
    float size_{0.4f};
    float pitch_{0.0f};
    float density_{0.5f};
    float texture_{0.5f};
    float feedback_{0.35f};
    float mix_{0.5f};
};

} // namespace abd::axmod::dsp
