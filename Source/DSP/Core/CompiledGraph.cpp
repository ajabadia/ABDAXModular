#include "Core/CompiledGraph.h"

#include <algorithm>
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
    std::uint32_t audioOutKey)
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
        slot.isAudioIn = (audioInKey != 0 && sp.instanceKey == audioInKey) || (sp.moduleId == spec::ModuleId::audio_in);
        slot.isAudioOut = (audioOutKey != 0 && sp.instanceKey == audioOutKey) || (sp.moduleId == spec::ModuleId::audio_out);
        slot.inOffset = totalIn;
        slot.numInputs = sp.numInputs;
        slot.allocInputs = slot.isAudioIn ? std::max<std::uint16_t>(2, sp.numInputs) : sp.numInputs;
        slot.outOffset = totalOut;
        slot.numOutputs = sp.numOutputs;
        slot.allocOutputs = slot.isAudioOut ? std::max<std::uint16_t>(2, sp.numOutputs) : sp.numOutputs;
        if (slot.isAudioOut) graph->audioOutSlot_ = static_cast<int>(rank);
        totalIn += slot.allocInputs;
        totalOut += slot.allocOutputs;
        graph->execKeys_.push_back(slot.instanceKey);
        graph->nodes_.push_back(std::move(slot));
    }

    graph->inBuses_.resize(totalIn);
    graph->outBuses_.resize(totalOut);
    graph->prevOutBuses_.resize(totalOut);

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

void CompiledGraph::processSubBlock(const ProcessContext& ctx,
                                    const float* extInL,
                                    const float* extInR,
                                    float* outL,
                                    float* outR) noexcept
{
    const std::size_t nSamples = std::min<std::size_t>(ctx.numSamples, kSubBlockSize);
    for (const auto& node : nodes_)
    {
        for (std::uint16_t p = 0; p < node.allocInputs; ++p)
        {
            inBuses_[node.inOffset + p].clear();
        }
        if (node.isAudioIn && extInL != nullptr && extInR != nullptr && node.allocInputs >= 2)
        {
            std::memcpy(inBuses_[node.inOffset].data[0], extInL, nSamples * sizeof(float));
            std::memcpy(inBuses_[node.inOffset + 1].data[0], extInR, nSamples * sizeof(float));
        }
        for (std::uint32_t wi = node.wireStart; wi < node.wireEnd; ++wi)
        {
            const WireOp& w = wires_[wi];
            const PortBus& src = w.isFeedback ? prevOutBuses_[w.srcOutBus] : outBuses_[w.srcOutBus];
            inBuses_[w.dstInBus].copyFrom(src);
        }
        if (node.module)
        {
            const PortBus* inPtr = node.allocInputs > 0 ? &inBuses_[node.inOffset] : nullptr;
            PortBus* outPtr = node.allocOutputs > 0 ? &outBuses_[node.outOffset] : nullptr;
            node.module->process(ctx, inPtr, outPtr);
        }
    }

    if (feedbackWires_ > 0 && !outBuses_.empty())
    {
        std::memcpy(prevOutBuses_.data(), outBuses_.data(), outBuses_.size() * sizeof(PortBus));
    }

    if (audioOutSlot_ >= 0 && nodes_[static_cast<std::size_t>(audioOutSlot_)].allocOutputs >= 2)
    {
        const std::uint32_t outOff = nodes_[static_cast<std::size_t>(audioOutSlot_)].outOffset;
        std::memcpy(outL, outBuses_[outOff].data[0], nSamples * sizeof(float));
        std::memcpy(outR, outBuses_[outOff + 1].data[0], nSamples * sizeof(float));
    }
    else
    {
        std::memset(outL, 0, nSamples * sizeof(float));
        std::memset(outR, 0, nSamples * sizeof(float));
    }
}

} // namespace abd::axmod::dsp
