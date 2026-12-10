#include "Core/CompiledGraph.h"
#include "Modules/KsolotiModules.h"
#include "Modules/Wave1Modules.h"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <queue>
#include <unordered_map>

namespace abd::axmod::dsp {

namespace {

struct PortKey
{
    std::uint32_t nodeIdx{0};
    std::uint16_t portIdx{0};
    bool operator==(const PortKey& other) const noexcept = default;
};

struct PortKeyHash
{
    std::size_t operator()(const PortKey& k) const noexcept
    {
        return (static_cast<std::size_t>(k.nodeIdx) << 16) ^ k.portIdx;
    }
};

struct ResolvedWire
{
    std::uint32_t srcNode{0};
    std::uint16_t srcPort{0};
    std::uint32_t dstNode{0};
    std::uint16_t dstPort{0};
    bool normalled{false};
};

} // namespace

std::unique_ptr<CompiledGraph> CompiledGraph::build(
    const std::vector<GraphNodeSpec>& specs,
    const std::vector<GraphWireSpec>& rawWires,
    std::uint32_t audioInKey,
    std::uint32_t audioOutKey,
    const std::vector<MidiRouteSpec>& midiRoutes,
    const std::vector<AudioBusPairSpec>& audioBuses,
    const std::vector<MidiRouteSpec>& midiOutRoutes)
{
    auto graph = std::make_unique<CompiledGraph>();
    const std::size_t n = specs.size();
    if (n == 0) return graph;

    std::unordered_map<std::uint32_t, std::uint32_t> keyToSpecIdx;
    keyToSpecIdx.reserve(n);
    for (std::size_t i = 0; i < n; ++i)
    {
        keyToSpecIdx[specs[i].instanceKey] = static_cast<std::uint32_t>(i);
    }

    std::unordered_map<std::uint32_t, AudioBusPairSpec> audioBusByKey;
    audioBusByKey.reserve(audioBuses.size());
    for (const auto& bus : audioBuses)
    {
        if (bus.chL < kMaxAudioChannels && bus.chR < kMaxAudioChannels)
            audioBusByKey[bus.instanceKey] = bus;
    }
    const AudioBusPairSpec defaultBus{};

    // Regla estricta: 1 cable maximo por entrada; manual sustituye a normalled.
    std::unordered_map<PortKey, ResolvedWire, PortKeyHash> uniqueInputs;
    for (const auto& w : rawWires)
    {
        const auto itFrom = keyToSpecIdx.find(w.fromInstanceKey);
        const auto itTo = keyToSpecIdx.find(w.toInstanceKey);
        if (itFrom == keyToSpecIdx.end() || itTo == keyToSpecIdx.end()) continue;

        const std::uint32_t src = itFrom->second;
        const std::uint32_t dst = itTo->second;
        if (w.fromPortIndex >= specs[src].numOutputs || w.toPortIndex >= specs[dst].numInputs) continue;

        const PortKey dstPort{dst, w.toPortIndex};
        const auto existing = uniqueInputs.find(dstPort);
        if (existing != uniqueInputs.end() && w.normalled && !existing->second.normalled)
        {
            continue;
        }
        uniqueInputs[dstPort] = ResolvedWire{src, w.fromPortIndex, dst, w.toPortIndex, w.normalled};
    }

    std::vector<std::uint32_t> inDegree(n, 0);
    std::vector<std::vector<std::uint32_t>> adj(n);
    for (const auto& [dstKey, rw] : uniqueInputs)
    {
        (void)dstKey;
        if (rw.srcNode != rw.dstNode)
        {
            adj[rw.srcNode].push_back(rw.dstNode);
            ++inDegree[rw.dstNode];
        }
    }

    std::priority_queue<std::uint32_t, std::vector<std::uint32_t>, std::greater<>> ready;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        if (inDegree[i] == 0) ready.push(i);
    }

    std::vector<std::uint32_t> order;
    order.reserve(n);
    std::vector<bool> visited(n, false);
    while (!ready.empty())
    {
        const std::uint32_t u = ready.top();
        ready.pop();
        visited[u] = true;
        order.push_back(u);
        for (const std::uint32_t v : adj[u])
        {
            if (--inDegree[v] == 0) ready.push(v);
        }
    }
    for (std::uint32_t i = 0; i < n; ++i)
    {
        if (!visited[i]) order.push_back(i);
    }

    std::vector<std::uint32_t> specToRank(n, 0);
    for (std::uint32_t r = 0; r < order.size(); ++r)
    {
        specToRank[order[r]] = r;
    }

    graph->nodes_.reserve(n);
    graph->execKeys_.reserve(n);
    std::uint32_t totalIn = 0;
    std::uint32_t totalOut = 0;
    for (std::size_t rank = 0; rank < order.size(); ++rank)
    {
        const auto& sp = specs[order[rank]];
        NodeSlot slot;
        slot.instanceKey = sp.instanceKey;
        slot.module = sp.module;
        slot.bypassed = sp.bypassed;
        slot.isAudioIn = (audioInKey != 0 && sp.instanceKey == audioInKey)
            || (sp.moduleId == spec::ModuleId::audio_in)
            || (sp.moduleId == spec::ModuleId::audio_in_8);
        slot.isAudioOut = (audioOutKey != 0 && sp.instanceKey == audioOutKey)
            || (sp.moduleId == spec::ModuleId::audio_out)
            || (sp.moduleId == spec::ModuleId::audio_out_8);
        const AudioBusPairSpec& bus = audioBusByKey.count(sp.instanceKey) > 0
            ? audioBusByKey[sp.instanceKey] : defaultBus;
        slot.audioInL = bus.chL;
        slot.audioInR = bus.chR;
        slot.audioOutL = bus.chL;
        slot.audioOutR = bus.chR;
        slot.inOffset = totalIn;
        slot.numInputs = sp.numInputs;
        slot.allocInputs = slot.isAudioIn
            ? std::max<std::uint16_t>(sp.moduleId == spec::ModuleId::audio_in_8 ? 8 : 2, sp.numInputs)
            : sp.numInputs;
        slot.outOffset = totalOut;
        slot.numOutputs = sp.numOutputs;
        slot.allocOutputs = slot.isAudioOut
            ? std::max<std::uint16_t>(sp.moduleId == spec::ModuleId::audio_out_8 ? 8 : 2, sp.numOutputs)
            : sp.numOutputs;
        totalIn += slot.allocInputs;
        totalOut += slot.allocOutputs;
        graph->execKeys_.push_back(slot.instanceKey);
        graph->nodes_.push_back(std::move(slot));
    }

    graph->inBuses_.resize(totalIn);
    graph->outBuses_.resize(totalOut);
    graph->prevOutBuses_.resize(totalOut);
    graph->nodeCpuNs_.assign(graph->nodes_.size(), 0.0f);

    std::vector<std::vector<WireOp>> perNodeWires(n);
    for (const auto& [dstKey, rw] : uniqueInputs)
    {
        (void)dstKey;
        const std::uint32_t srcRank = specToRank[rw.srcNode];
        const std::uint32_t dstRank = specToRank[rw.dstNode];
        const bool isFb = (srcRank >= dstRank);
        if (isFb) ++graph->feedbackWires_;

        perNodeWires[dstRank].push_back(WireOp{
            graph->nodes_[srcRank].outOffset + rw.srcPort,
            graph->nodes_[dstRank].inOffset + rw.dstPort,
            isFb,
        });
    }

    for (std::size_t rank = 0; rank < n; ++rank)
    {
        graph->nodes_[rank].wireStart = static_cast<std::uint32_t>(graph->wires_.size());
        for (const auto& op : perNodeWires[rank]) graph->wires_.push_back(op);
        graph->nodes_[rank].wireEnd = static_cast<std::uint32_t>(graph->wires_.size());
    }
    graph->totalWires_ = graph->wires_.size();

    std::unordered_map<std::uint32_t, MidiRouteSpec> explicitRoutes;
    explicitRoutes.reserve(midiRoutes.size());
    for (const auto& route : midiRoutes)
    {
        const auto it = keyToSpecIdx.find(route.instanceKey);
        if (it == keyToSpecIdx.end()) continue;
        if (specs[it->second].moduleId != spec::ModuleId::midi_cv) continue;
        explicitRoutes[route.instanceKey] = route;
    }

    graph->midiRoutes_.reserve(explicitRoutes.size());
    for (std::size_t i = 0; i < n; ++i)
    {
        if (specs[i].moduleId != spec::ModuleId::midi_cv) continue;
        const auto rank = specToRank[i];
        auto* midi = static_cast<MidiCvModule*>(graph->nodes_[rank].module.get());
        if (midi == nullptr) continue;

        // Sin ruta explicita, el modulo recibe todos los eventos (compatibilidad).
        const auto routeIt = explicitRoutes.find(specs[i].instanceKey);
        const MidiRouteSpec route = routeIt != explicitRoutes.end()
            ? routeIt->second : MidiRouteSpec{specs[i].instanceKey, 0, 0};
        graph->midiRoutes_.push_back(MidiRouteSlot{
            midi,
            route.portHash,
            static_cast<std::uint16_t>(std::min<std::uint16_t>(route.channel, 16)),
        });
    }

    std::unordered_map<std::uint32_t, MidiRouteSpec> explicitOutRoutes;
    explicitOutRoutes.reserve(midiOutRoutes.size());
    for (const auto& route : midiOutRoutes)
    {
        const auto it = keyToSpecIdx.find(route.instanceKey);
        if (it == keyToSpecIdx.end()) continue;
        if (specs[it->second].moduleId != spec::ModuleId::midi_out) continue;
        explicitOutRoutes[route.instanceKey] = route;
    }
    for (std::size_t i = 0; i < n; ++i)
    {
        if (specs[i].moduleId != spec::ModuleId::midi_out) continue;
        auto* midiOut = dynamic_cast<MidiOutModule*>(graph->nodes_[specToRank[i]].module.get());
        if (midiOut == nullptr) continue;
        const auto routeIt = explicitOutRoutes.find(specs[i].instanceKey);
        const MidiRouteSpec route = routeIt != explicitOutRoutes.end()
            ? routeIt->second : MidiRouteSpec{specs[i].instanceKey, 0, 0};
        midiOut->setOutputRoute(route.portHash,
                               static_cast<std::uint16_t>(std::min<std::uint16_t>(route.channel, 16)),
                               specs[i].instanceKey);
    }

    return graph;
}

void CompiledGraph::prepare(double sampleRate, std::uint32_t maxSubBlock) noexcept
{
    for (auto& node : nodes_)
    {
        if (node.module) node.module->prepare(sampleRate, maxSubBlock);
    }
    reset();
}

void CompiledGraph::reset() noexcept
{
    for (auto& b : inBuses_) b.clear();
    for (auto& b : outBuses_) b.clear();
    for (auto& b : prevOutBuses_) b.clear();
    for (auto& node : nodes_)
    {
        if (node.module) node.module->reset();
    }
}

bool CompiledGraph::setParam(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept
{
    for (const auto& node : nodes_)
    {
        if (node.instanceKey == instanceKey && node.module)
        {
            node.module->setParam(param, value);
            return true;
        }
    }
    return false;
}

void CompiledGraph::dispatchMidi(const MidiEvent& event) noexcept
{
    for (auto& route : midiRoutes_)
    {
        if (route.midi == nullptr) continue;
        if (event.portHash != 0 && route.portHash != 0 && event.portHash != route.portHash) continue;
        if (event.channel != 0 && route.channel != 0 && event.channel != route.channel) continue;

        switch (event.kind)
        {
            case MidiEvent::Kind::noteOn:
                route.midi->noteOn(event.note, event.value);
                break;
            case MidiEvent::Kind::noteOff:
                route.midi->noteOff(event.note);
                break;
            case MidiEvent::Kind::allNotesOff:
                route.midi->reset();
                break;
            case MidiEvent::Kind::pitchBend:
                route.midi->setPitchBend(event.value);
                break;
            case MidiEvent::Kind::modWheel:
                route.midi->setModWheel(event.value);
                break;
            case MidiEvent::Kind::controlChange:
                if (event.controller == 1) route.midi->setModWheel(event.value);
                else if (event.controller == 120 || event.controller == 123) route.midi->reset();
                break;
        }
    }
}

void CompiledGraph::processSubBlock(const ProcessContext& ctx,
                                    const float* extInL,
                                    const float* extInR,
                                    float* outL,
                                    float* outR) noexcept
{
    const float* inputs[2] {extInL, extInR};
    float* outputs[2] {outL, outR};
    processSubBlock(ctx, AudioIoView{inputs, (extInL != nullptr && extInR != nullptr) ? 2u : 0u, outputs, 2u});
}

void CompiledGraph::resetCpuAccumulators() noexcept
{
    std::fill(nodeCpuNs_.begin(), nodeCpuNs_.end(), 0.0f);
}

void CompiledGraph::setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept
{
    if (instanceKey == 0)
    {
        clearTarget();
        return;
    }
    probeActive_.store(false, std::memory_order_relaxed);
    probeInstanceKey_.store(instanceKey, std::memory_order_relaxed);
    probePortIndex_.store(portIndex, std::memory_order_relaxed);
    probeInput_.store(input, std::memory_order_relaxed);
    probeValue_.store(0.0f, std::memory_order_relaxed);
    probePeak_.store(0.0f, std::memory_order_relaxed);
    probeChannels_.store(1u, std::memory_order_relaxed);
    probeValid_.store(false, std::memory_order_relaxed);
    probeActive_.store(true, std::memory_order_release);
}

void CompiledGraph::clearTarget() noexcept
{
    probeActive_.store(false, std::memory_order_release);
    probeValid_.store(false, std::memory_order_relaxed);
    probeValue_.store(0.0f, std::memory_order_relaxed);
    probePeak_.store(0.0f, std::memory_order_relaxed);
    probeChannels_.store(1u, std::memory_order_relaxed);
}

SignalProbeSnapshot CompiledGraph::readSignalProbe() const noexcept
{
    if (!probeActive_.load(std::memory_order_acquire)) return {};
    return SignalProbeSnapshot{
        probeValue_.load(std::memory_order_relaxed),
        probePeak_.load(std::memory_order_relaxed),
        std::clamp(probeChannels_.load(std::memory_order_relaxed), 1u, static_cast<std::uint32_t>(kMaxPolyVoices)),
        probeValid_.load(std::memory_order_acquire),
    };
}

void CompiledGraph::updateSignalProbe() noexcept
{
    if (!probeActive_.load(std::memory_order_relaxed)) return;

    float value = 0.0f;
    float peak = 0.0f;
    std::uint32_t channels = 1u;
    bool valid = false;
    const std::uint32_t instanceKey = probeInstanceKey_.load(std::memory_order_relaxed);
    const std::uint16_t portIndex = probePortIndex_.load(std::memory_order_relaxed);
    const bool input = probeInput_.load(std::memory_order_relaxed);

    for (const auto& node : nodes_)
    {
        if (node.instanceKey != instanceKey) continue;
        const std::uint16_t portLimit = input ? node.allocInputs : node.allocOutputs;
        if (portIndex >= portLimit) break;

        const auto& bus = input ? inBuses_[node.inOffset + portIndex] : outBuses_[node.outOffset + portIndex];
        channels = std::clamp(bus.activeChannels, 1u, static_cast<std::uint32_t>(kMaxPolyVoices));
        value = PortBus::sanitizeSample(bus.data[0][0]);
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            for (std::size_t sample = 0; sample < kSubBlockSize; ++sample)
            {
                const float x = PortBus::sanitizeSample(bus.data[channel][sample]);
                peak = std::max(peak, std::fabs(x));
            }
        }
        valid = true;
        break;
    }

    probeValue_.store(value, std::memory_order_relaxed);
    probePeak_.store(peak, std::memory_order_relaxed);
    probeChannels_.store(channels, std::memory_order_relaxed);
    probeValid_.store(valid, std::memory_order_release);
}

void CompiledGraph::processSubBlock(const ProcessContext& ctx, const AudioIoView& audio) noexcept
{
    processSubBlock(ctx, audio, false);
}

void CompiledGraph::processSubBlock(const ProcessContext& ctx, const AudioIoView& audio, bool measureCpu) noexcept
{
    const std::size_t nSamples = std::min<std::size_t>(ctx.numSamples, kSubBlockSize);
    const std::uint32_t numIn = std::min<std::uint32_t>(audio.numInputs, kMaxAudioChannels);
    const std::uint32_t numOut = std::min<std::uint32_t>(audio.numOutputs, kMaxAudioChannels);

    for (std::uint32_t ch = 0; ch < numOut; ++ch)
    {
        if (audio.outputs != nullptr && audio.outputs[ch] != nullptr)
            std::memset(audio.outputs[ch], 0, nSamples * sizeof(float));
    }

    for (std::size_t nodeIdx = 0; nodeIdx < nodes_.size(); ++nodeIdx)
    {
        const auto& node = nodes_[nodeIdx];
        for (std::uint16_t p = 0; p < node.allocInputs; ++p)
        {
            inBuses_[node.inOffset + p].clear();
            inBuses_[node.inOffset + p].activeChannels = 0; // no wire; connected mono remains 1 after copyFrom
        }
        if (node.isAudioIn && node.allocInputs >= 8 && audio.inputs != nullptr)
        {
            for (std::uint32_t ch = 0; ch < 8 && ch < numIn; ++ch)
            {
                if (audio.inputs[ch] != nullptr)
                    std::memcpy(inBuses_[node.inOffset + ch].data[0], audio.inputs[ch], nSamples * sizeof(float));
            }
        }
        else if (node.isAudioIn && node.allocInputs >= 2 && audio.inputs != nullptr)
        {
            const std::uint32_t chL = node.audioInL;
            const std::uint32_t chR = node.audioInR;
            if (chL < numIn && chR < numIn && audio.inputs[chL] != nullptr && audio.inputs[chR] != nullptr)
            {
                std::memcpy(inBuses_[node.inOffset].data[0], audio.inputs[chL], nSamples * sizeof(float));
                std::memcpy(inBuses_[node.inOffset + 1].data[0], audio.inputs[chR], nSamples * sizeof(float));
            }
        }
        for (std::uint32_t wi = node.wireStart; wi < node.wireEnd; ++wi)
        {
            const WireOp& w = wires_[wi];
            const PortBus& src = w.isFeedback ? prevOutBuses_[w.srcOutBus] : outBuses_[w.srcOutBus];
            inBuses_[w.dstInBus].copyFrom(src);
        }
        if (node.bypassed)
        {
            for (std::uint16_t p = 0; p < node.allocOutputs; ++p)
            {
                if (p < node.allocInputs)
                    outBuses_[node.outOffset + p].copyFrom(inBuses_[node.inOffset + p]);
                else if (node.allocInputs == 1)
                    outBuses_[node.outOffset + p].copyFrom(inBuses_[node.inOffset]);
                else
                    outBuses_[node.outOffset + p].clear();
            }
        }
        else if (node.module)
        {
            const PortBus* inPtr = node.allocInputs > 0 ? &inBuses_[node.inOffset] : nullptr;
            PortBus* outPtr = node.allocOutputs > 0 ? &outBuses_[node.outOffset] : nullptr;
            if (measureCpu && nodeIdx < nodeCpuNs_.size())
            {
                const auto t0 = std::chrono::steady_clock::now();
                node.module->process(ctx, inPtr, outPtr);
                const auto dt = std::chrono::duration_cast<std::chrono::nanoseconds>(
                    std::chrono::steady_clock::now() - t0).count();
                nodeCpuNs_[nodeIdx] += static_cast<float>(dt > 0 ? dt : 0);
            }
            else
            {
                node.module->process(ctx, inPtr, outPtr);
            }
        }
    }

    if (feedbackWires_ > 0 && !outBuses_.empty())
    {
        std::memcpy(prevOutBuses_.data(), outBuses_.data(), outBuses_.size() * sizeof(PortBus));
    }

    updateSignalProbe();

    if (audio.outputs == nullptr || numOut == 0) return;
    for (const auto& outNode : nodes_)
    {
        if (!outNode.isAudioOut || outNode.allocOutputs < 2) continue;
        if (outNode.allocOutputs >= 8)
        {
            for (std::uint32_t ch = 0; ch < 8; ++ch)
            {
                const std::uint32_t dstCh = ch < numOut ? ch : (ch % numOut);
                if (audio.outputs[dstCh] == nullptr) continue;
                const float* src = outBuses_[outNode.outOffset + ch].data[0];
                if (ch < numOut)
                {
                    std::memcpy(audio.outputs[dstCh], src, nSamples * sizeof(float));
                }
                else
                {
                    for (std::uint32_t i = 0; i < nSamples; ++i)
                        audio.outputs[dstCh][i] += src[i];
                }
            }
            continue;
        }
        const std::uint32_t chL = outNode.audioOutL;
        const std::uint32_t chR = outNode.audioOutR;
        if (chL >= numOut || chR >= numOut) continue;
        if (audio.outputs[chL] != nullptr)
            std::memcpy(audio.outputs[chL], outBuses_[outNode.outOffset].data[0], nSamples * sizeof(float));
        if (audio.outputs[chR] != nullptr && chR != chL)
            std::memcpy(audio.outputs[chR], outBuses_[outNode.outOffset + 1].data[0], nSamples * sizeof(float));
    }
}

} // namespace abd::axmod::dsp
