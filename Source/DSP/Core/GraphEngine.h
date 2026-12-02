#pragma once

#include "Core/CompiledGraph.h"
#include "Core/PortBus.h"
#include "DspEffects/MasterSafetyLimiter.h"

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <vector>

namespace abd::axmod::dsp {

struct ParamEvent
{
    std::uint32_t instanceKey{0};
    spec::ParamId param{spec::ParamId::none};
    float value{0.0f};
};
static_assert(std::is_trivially_copyable_v<ParamEvent>, "ParamEvent must be trivially copyable");

class GraphEngine
{
public:
    GraphEngine() noexcept = default;
    ~GraphEngine();

    GraphEngine(const GraphEngine&) = delete;
    GraphEngine& operator=(const GraphEngine&) = delete;

    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept;
    void reset() noexcept;

    // Control thread API (non-RT): publishes new graph via atomic RCU swap and frees retired ones safely.
    void publishGraph(std::unique_ptr<CompiledGraph> nextGraph);
    std::size_t reclaimRetired();
    [[nodiscard]] std::size_t retiredCount() const noexcept { return retired_.size(); }

    // Wait-free SPSC parameter push from control/bridge thread to audio thread.
    bool pushParamChange(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept;

    void setTransport(double bpm, bool playing) noexcept;
    void setLimiterEnabled(bool enabled) noexcept { limiter_.setEnabled(enabled); }
    void setDcBlockerEnabled(bool enabled) noexcept { dcBlockerEnabled_ = enabled; }

    // Audio thread entrypoint: strict 0 heap allocations, 0 locks.
    void processBlock(const float* inL,
                      const float* inR,
                      float* outL,
                      float* outR,
                      std::uint32_t numFrames) noexcept;

    [[nodiscard]] std::uint64_t audioEpoch() const noexcept
    {
        return audioEpoch_.load(std::memory_order_acquire);
    }

private:
    struct RetiredGraph
    {
        std::unique_ptr<CompiledGraph> graph;
        std::uint64_t retiredAtEpoch{0};
    };

    struct DcBlockerState
    {
        float xPrev{0.0f};
        float yPrev{0.0f};
    };

    void drainParamQueue(CompiledGraph* graph) noexcept;
    void applyDcBlocker(float* buf, std::uint32_t numFrames, DcBlockerState& state) noexcept;

    static constexpr std::size_t kParamQueueCap = 1024;
    static constexpr std::size_t kParamQueueMask = kParamQueueCap - 1;

    std::atomic<CompiledGraph*> activeGraph_{nullptr};
    std::atomic<std::uint64_t> audioEpoch_{0};
    std::atomic<bool> inAudioBlock_{false};

    std::vector<RetiredGraph> retired_;

    std::array<ParamEvent, kParamQueueCap> paramQueue_{};
    std::atomic<std::size_t> paramWriteIdx_{0};
    std::atomic<std::size_t> paramReadIdx_{0};

    double sampleRate_{48000.0};
    std::uint32_t maxBlockSize_{512};
    std::atomic<double> bpm_{120.0};
    std::atomic<bool> transportPlaying_{false};

    bool dcBlockerEnabled_{true};
    float dcR_{0.9993f};
    DcBlockerState dcStateL_{};
    DcBlockerState dcStateR_{};
    abd::dsp::MasterSafetyLimiter limiter_{};
};

} // namespace abd::axmod::dsp
