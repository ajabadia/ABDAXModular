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

    // Audio thread only: el grafo activo filtra por puerto/canal y reparte a midi_cv.
    void dispatchMidiEvent(const MidiEvent& event) noexcept;

    // Consumer thread only: drena eventos generados por midi_out.
    std::size_t drainMidiOut(MidiEvent* dst, std::size_t maxEvents) noexcept
    {
        return midiOutQueue_.drain(dst, maxEvents);
    }
    void clearMidiOut() noexcept { midiOutQueue_.clear(); }

    void setTransport(double bpm, bool playing) noexcept;
    [[nodiscard]] double transportBpm() const noexcept { return bpm_.load(std::memory_order_relaxed); }
    [[nodiscard]] bool isTransportPlaying() const noexcept { return transportPlaying_.load(std::memory_order_relaxed); }
    void setLimiterEnabled(bool enabled) noexcept;
    void setDcBlockerEnabled(bool enabled) noexcept { dcBlockerEnabled_ = enabled; }
    void setCpuMeterEnabled(bool enabled) noexcept;
    [[nodiscard]] bool isCpuMeterEnabled() const noexcept { return cpuMeterEnabled_.load(std::memory_order_relaxed); }
    [[nodiscard]] float totalCpuPct() const noexcept { return totalCpuPct_.load(std::memory_order_relaxed); }
    std::size_t readNodeCpu(std::uint32_t* dstKeys, float* dstPct, std::size_t maxCount) const noexcept;

    void setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept;
    void clearTarget() noexcept;
    [[nodiscard]] bool signalProbeActive() const noexcept;
    [[nodiscard]] SignalProbeSnapshot readSignalProbe() const noexcept;

    // Audio thread entrypoint: strict 0 heap allocations, 0 locks.
    // Los arrays contienen canales logicos (main 0-1, aux 2-3/4-5/6-7); nullptr = bus ausente.
    void processBlock(const float* const* inputs,
                      std::uint32_t numInputs,
                      float* const* outputs,
                      std::uint32_t numOutputs,
                      std::uint32_t numFrames) noexcept;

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
    static constexpr std::size_t kMaxCpuMeterNodes = 256;

    std::atomic<CompiledGraph*> activeGraph_{nullptr};
    std::atomic<std::uint64_t> audioEpoch_{0};
    std::atomic<bool> inAudioBlock_{false};

    std::vector<RetiredGraph> retired_;

    std::array<ParamEvent, kParamQueueCap> paramQueue_{};
    std::atomic<std::size_t> paramWriteIdx_{0};
    std::atomic<std::size_t> paramReadIdx_{0};

    MidiOutQueue midiOutQueue_{};

    double sampleRate_{48000.0};
    std::uint32_t maxBlockSize_{512};
    std::atomic<double> bpm_{120.0};
    std::atomic<bool> transportPlaying_{false};

    bool dcBlockerEnabled_{true};
    float dcR_{0.9993f};
    std::array<DcBlockerState, kMaxAudioChannels> dcStates_{};
    std::array<abd::dsp::MasterSafetyLimiter, kMaxAudioChannels / 2> limiters_{};

    std::atomic<bool> cpuMeterEnabled_{false};
    std::atomic<float> totalCpuPct_{0.0f};
    std::atomic<std::uint32_t> cpuNodeCount_{0};
    std::array<std::atomic<std::uint32_t>, kMaxCpuMeterNodes> cpuNodeKeys_{};
    std::array<std::atomic<float>, kMaxCpuMeterNodes> cpuNodePct_{};
};

} // namespace abd::axmod::dsp
