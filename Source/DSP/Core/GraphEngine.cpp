#include "Core/GraphEngine.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace abd::axmod::dsp {

namespace {
inline constexpr double kTwoPi = 6.28318530717958647692;
} // namespace

GraphEngine::~GraphEngine()
{
    retired_.clear();
    delete activeGraph_.exchange(nullptr, std::memory_order_acq_rel);
}

void GraphEngine::prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    maxBlockSize_ = std::max<std::uint32_t>(1, maxBlockSize);

    const double coeff = 1.0 - (kTwoPi * 5.0 / sampleRate_);
    dcR_ = static_cast<float>(std::clamp(coeff, 0.9, 0.99995));
    limiter_.prepare(sampleRate_);
    limiter_.setCeilingDb(-0.2f);
    reset();

    if (auto* g = activeGraph_.load(std::memory_order_acquire))
    {
        g->prepare(sampleRate_, static_cast<std::uint32_t>(kSubBlockSize));
    }
}

void GraphEngine::reset() noexcept
{
    dcStateL_ = {};
    dcStateR_ = {};
    limiter_.reset();
    if (auto* g = activeGraph_.load(std::memory_order_acquire))
    {
        g->reset();
    }
}

void GraphEngine::publishGraph(std::unique_ptr<CompiledGraph> nextGraph)
{
    if (nextGraph)
    {
        nextGraph->prepare(sampleRate_, static_cast<std::uint32_t>(kSubBlockSize));
    }
    const std::uint64_t epochSnapshot = audioEpoch_.load(std::memory_order_acquire);
    CompiledGraph* rawNext = nextGraph.release();
    CompiledGraph* prev = activeGraph_.exchange(rawNext, std::memory_order_acq_rel);
    if (prev != nullptr)
    {
        retired_.push_back(RetiredGraph{std::unique_ptr<CompiledGraph>(prev), epochSnapshot});
    }
    reclaimRetired();
}

std::size_t GraphEngine::reclaimRetired()
{
    const std::uint64_t currentEpoch = audioEpoch_.load(std::memory_order_acquire);
    const bool audioActive = inAudioBlock_.load(std::memory_order_acquire);
    std::size_t reclaimed = 0;

    auto it = retired_.begin();
    while (it != retired_.end())
    {
        if (!audioActive || currentEpoch > it->retiredAtEpoch)
        {
            it = retired_.erase(it);
            ++reclaimed;
        }
        else
        {
            ++it;
        }
    }
    return reclaimed;
}

bool GraphEngine::pushParamChange(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept
{
    const std::size_t w = paramWriteIdx_.load(std::memory_order_relaxed);
    const std::size_t r = paramReadIdx_.load(std::memory_order_acquire);
    if ((w - r) >= kParamQueueCap) return false;

    paramQueue_[w & kParamQueueMask] = ParamEvent{instanceKey, param, value};
    paramWriteIdx_.store(w + 1, std::memory_order_release);
    return true;
}

void GraphEngine::setTransport(double bpm, bool playing) noexcept
{
    bpm_.store(std::clamp(bpm, 20.0, 400.0), std::memory_order_relaxed);
    transportPlaying_.store(playing, std::memory_order_relaxed);
}

void GraphEngine::drainParamQueue(CompiledGraph* graph) noexcept
{
    std::size_t r = paramReadIdx_.load(std::memory_order_relaxed);
    const std::size_t w = paramWriteIdx_.load(std::memory_order_acquire);
    while (r != w)
    {
        const ParamEvent& ev = paramQueue_[r & kParamQueueMask];
        if (graph != nullptr)
        {
            graph->setParam(ev.instanceKey, ev.param, ev.value);
        }
        ++r;
    }
    paramReadIdx_.store(r, std::memory_order_release);
}

void GraphEngine::applyDcBlocker(float* buf, std::uint32_t numFrames, DcBlockerState& state) noexcept
{
    for (std::uint32_t i = 0; i < numFrames; ++i)
    {
        const float x = PortBus::sanitizeSample(buf[i]);
        const float y = x - state.xPrev + dcR_ * state.yPrev;
        state.xPrev = x;
        state.yPrev = PortBus::sanitizeSample(y);
        buf[i] = state.yPrev;
    }
}

void GraphEngine::processBlock(const float* inL,
                               const float* inR,
                               float* outL,
                               float* outR,
                               std::uint32_t numFrames) noexcept
{
    if (outL == nullptr || outR == nullptr || numFrames == 0) return;

    inAudioBlock_.store(true, std::memory_order_seq_cst);
    CompiledGraph* graph = activeGraph_.load(std::memory_order_acquire);
    drainParamQueue(graph);

    if (graph == nullptr)
    {
        std::memset(outL, 0, static_cast<std::size_t>(numFrames) * sizeof(float));
        std::memset(outR, 0, static_cast<std::size_t>(numFrames) * sizeof(float));
        audioEpoch_.fetch_add(1, std::memory_order_release);
        inAudioBlock_.store(false, std::memory_order_release);
        return;
    }

    const double bpm = bpm_.load(std::memory_order_relaxed);
    const bool playing = transportPlaying_.load(std::memory_order_relaxed);

    std::uint32_t offset = 0;
    while (offset < numFrames)
    {
        const std::uint32_t chunk = std::min<std::uint32_t>(static_cast<std::uint32_t>(kSubBlockSize), numFrames - offset);
        std::array<float, kSubBlockSize> cleanInL{};
        std::array<float, kSubBlockSize> cleanInR{};
        if (inL != nullptr && inR != nullptr)
        {
            for (std::uint32_t i = 0; i < chunk; ++i)
            {
                cleanInL[i] = PortBus::sanitizeSample(inL[offset + i]);
                cleanInR[i] = PortBus::sanitizeSample(inR[offset + i]);
            }
        }

        const ProcessContext ctx{sampleRate_, chunk, bpm, playing};
        graph->processSubBlock(
            ctx,
            inL ? cleanInL.data() : nullptr,
            inR ? cleanInR.data() : nullptr,
            outL + offset,
            outR + offset);
        offset += chunk;
    }

    if (dcBlockerEnabled_)
    {
        applyDcBlocker(outL, numFrames, dcStateL_);
        applyDcBlocker(outR, numFrames, dcStateR_);
    }
    else
    {
        for (std::uint32_t i = 0; i < numFrames; ++i)
        {
            outL[i] = PortBus::sanitizeSample(outL[i]);
            outR[i] = PortBus::sanitizeSample(outR[i]);
        }
    }

    limiter_.process(outL, outR, static_cast<int>(numFrames));

    audioEpoch_.fetch_add(1, std::memory_order_release);
    inAudioBlock_.store(false, std::memory_order_release);
}

} // namespace abd::axmod::dsp
