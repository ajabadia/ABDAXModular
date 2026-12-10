#pragma once

#include "Core/IModuleDsp.h"
#include "Core/PortBus.h"
#include "Core/Routing.h"

#include <atomic>
#include <cstdint>
#include <memory>
#include <vector>

namespace abd::axmod::dsp {

class MidiCvModule;
class MidiOutModule;

struct AudioIoView
{
    const float* const* inputs{nullptr};
    std::uint32_t numInputs{0};
    float* const* outputs{nullptr};
    std::uint32_t numOutputs{0};
};

struct GraphNodeSpec
{
    std::uint32_t instanceKey{0};
    spec::ModuleId moduleId{spec::ModuleId::vco};
    std::uint16_t numInputs{0};
    std::uint16_t numOutputs{0};
    std::shared_ptr<IModuleDsp> module;
    bool bypassed{false};
};

struct GraphWireSpec
{
    std::uint32_t fromInstanceKey{0};
    std::uint16_t fromPortIndex{0};
    std::uint32_t toInstanceKey{0};
    std::uint16_t toPortIndex{0};
    bool normalled{false};
};

struct WireOp
{
    std::uint32_t srcOutBus{0};
    std::uint32_t dstInBus{0};
    bool isFeedback{false};
};

struct SignalProbeSnapshot
{
    float value{0.0f};
    float peak{0.0f};
    std::uint32_t activeChannels{1};
    bool valid{false};
};

class CompiledGraph
{
public:
    static std::unique_ptr<CompiledGraph> build(
        const std::vector<GraphNodeSpec>& nodes,
        const std::vector<GraphWireSpec>& wires,
        std::uint32_t audioInKey = 0,
        std::uint32_t audioOutKey = 0,
        const std::vector<MidiRouteSpec>& midiRoutes = {},
        const std::vector<AudioBusPairSpec>& audioBuses = {},
        const std::vector<MidiRouteSpec>& midiOutRoutes = {});

    void prepare(double sampleRate, std::uint32_t maxSubBlock) noexcept;
    void reset() noexcept;

    bool setParam(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept;

    // Audio thread only: rutea a todas las instancias midi_cv que coincidan.
    void dispatchMidi(const MidiEvent& event) noexcept;

    void processSubBlock(const ProcessContext& ctx,
                         const float* extInL,
                         const float* extInR,
                         float* outL,
                         float* outR) noexcept;

    void processSubBlock(const ProcessContext& ctx, const AudioIoView& audio) noexcept;
    void processSubBlock(const ProcessContext& ctx, const AudioIoView& audio, bool measureCpu) noexcept;

    void resetCpuAccumulators() noexcept;

    void setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept;
    void clearTarget() noexcept;
    [[nodiscard]] SignalProbeSnapshot readSignalProbe() const noexcept;
    [[nodiscard]] bool signalProbeActive() const noexcept { return probeActive_.load(std::memory_order_relaxed); }

    [[nodiscard]] const std::vector<float>& nodeCpuNs() const noexcept { return nodeCpuNs_; }

    [[nodiscard]] std::size_t nodeCount() const noexcept { return nodes_.size(); }
    [[nodiscard]] std::size_t wireCount() const noexcept { return totalWires_; }
    [[nodiscard]] std::size_t feedbackWireCount() const noexcept { return feedbackWires_; }
    [[nodiscard]] const std::vector<std::uint32_t>& executionOrderKeys() const noexcept { return execKeys_; }

private:
    void updateSignalProbe() noexcept;

    struct NodeSlot
    {
        std::uint32_t instanceKey{0};
        std::shared_ptr<IModuleDsp> module;
        std::uint32_t inOffset{0};
        std::uint16_t numInputs{0};
        std::uint16_t allocInputs{0};
        std::uint32_t outOffset{0};
        std::uint16_t numOutputs{0};
        std::uint16_t allocOutputs{0};
        std::uint32_t wireStart{0};
        std::uint32_t wireEnd{0};
        bool isAudioIn{false};
        bool isAudioOut{false};
        bool bypassed{false};
        std::uint8_t audioInL{0};
        std::uint8_t audioInR{1};
        std::uint8_t audioOutL{0};
        std::uint8_t audioOutR{1};
    };

    struct MidiRouteSlot
    {
        MidiCvModule* midi{nullptr};
        std::uint64_t portHash{0};
        std::uint16_t channel{0};
    };

    std::vector<NodeSlot> nodes_;
    std::vector<std::uint32_t> execKeys_;
    std::vector<float> nodeCpuNs_;
    std::vector<WireOp> wires_;
    std::vector<PortBus> inBuses_;
    std::vector<PortBus> outBuses_;
    std::vector<PortBus> prevOutBuses_;
    std::vector<MidiRouteSlot> midiRoutes_;
    std::size_t totalWires_{0};
    std::size_t feedbackWires_{0};

    std::atomic<bool> probeActive_{false};
    std::atomic<bool> probeInput_{true};
    std::atomic<std::uint32_t> probeInstanceKey_{0};
    std::atomic<std::uint16_t> probePortIndex_{0};
    std::atomic<float> probeValue_{0.0f};
    std::atomic<float> probePeak_{0.0f};
    std::atomic<std::uint32_t> probeChannels_{1};
    std::atomic<bool> probeValid_{false};
};

} // namespace abd::axmod::dsp
