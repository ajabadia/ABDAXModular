#pragma once

#include "Core/IModuleDsp.h"

#include <atomic>
#include <cstdint>
#include <vector>

namespace abd::axmod::dsp {

struct UserSampleData
{
    std::vector<float> left;
    std::vector<float> right;
    double sampleRate{48000.0};
};

// Stereo user WAV sampler compatible with Ksoloti wave/play fn stereo.
// Audio thread reads activeSample_ via atomic acquire with zero heap allocations.
class UserSamplerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::user_sampler; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    void setSamplePointer(const UserSampleData* sample) noexcept
    {
        activeSample_.store(sample, std::memory_order_release);
    }

private:
    std::atomic<const UserSampleData*> activeSample_{nullptr};
    double sampleRate_{48000.0};
    double phase_{0.0};
    bool playing_{false};
    bool prevStart_{false};
    bool prevStop_{false};
    int endPulseSamples_{0};
};

} // namespace abd::axmod::dsp
