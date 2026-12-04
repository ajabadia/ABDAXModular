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
    for (auto& limiter : limiters_)
    {
        limiter.prepare(sampleRate_);
        limiter.setCeilingDb(-0.2f);
    }
    reset();

    if (auto* g = activeGraph_.load(std::memory_order_acquire))
    {
        g->prepare(sampleRate_, static_cast<std::uint32_t>(kSubBlockSize));
    }
}

void GraphEngine::reset() noexcept
{
    dcStates_ = {};
    for (auto& limiter : limiters_) limiter.reset();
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

void GraphEngine::setLimiterEnabled(bool enabled) noexcept
{
    for (auto& limiter : limiters_) limiter.setEnabled(enabled);
}

void GraphEngine::dispatchMidiEvent(const MidiEvent& event) noexcept
{
    if (auto* graph = activeGraph_.load(std::memory_order_acquire))
        graph->dispatchMidi(event);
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
    const float* inputs[2] {inL, inR};
    float* outputs[2] {outL, outR};
    processBlock(inputs, (inL != nullptr && inR != nullptr) ? 2u : 0u, outputs, 2u, numFrames);
}

void GraphEngine::processBlock(const float* const* inputs,
                               std::uint32_t numInputs,
                               float* const* outputs,
                               std::uint32_t numOutputs,
                               std::uint32_t numFrames) noexcept
{
    if (outputs == nullptr || numOutputs == 0 || numFrames == 0) return;

    const std::uint32_t nIn = std::min<std::uint32_t>(numInputs, kMaxAudioChannels);
    const std::uint32_t nOut = std::min<std::uint32_t>(numOutputs, kMaxAudioChannels);

    inAudioBlock_.store(true, std::memory_order_seq_cst);
    CompiledGraph* graph = activeGraph_.load(std::memory_order_acquire);
    drainParamQueue(graph);

    if (graph == nullptr)
    {
        for (std::uint32_t ch = 0; ch < nOut; ++ch)
        {
            if (outputs[ch] != nullptr)
                std::memset(outputs[ch], 0, static_cast<std::size_t>(numFrames) * sizeof(float));
        }
        audioEpoch_.fetch_add(1, std::memory_order_release);
        inAudioBlock_.store(false, std::memory_order_release);
        return;
    }

    const double bpm = bpm_.load(std::memory_order_relaxed);
    const bool playing = transportPlaying_.load(std::memory_order_relaxed);

    std::array<std::array<float, kSubBlockSize>, kMaxAudioChannels> cleanInputs{};
    std::uint32_t offset = 0;
    while (offset < numFrames)
    {
        const std::uint32_t chunk = std::min<std::uint32_t>(static_cast<std::uint32_t>(kSubBlockSize), numFrames - offset);
        const float* cleanPtrs[kMaxAudioChannels] {};
        float* outPtrs[kMaxAudioChannels] {};

        for (std::uint32_t ch = 0; ch < nIn; ++ch)
        {
            if (inputs == nullptr || inputs[ch] == nullptr) continue;
            for (std::uint32_t i = 0; i < chunk; ++i)
                cleanInputs[ch][i] = PortBus::sanitizeSample(inputs[ch][offset + i]);
            cleanPtrs[ch] = cleanInputs[ch].data();
        }
        for (std::uint32_t ch = 0; ch < nOut; ++ch)
        {
            if (outputs[ch] != nullptr) outPtrs[ch] = outputs[ch] + offset;
        }

        const ProcessContext ctx{sampleRate_, chunk, bpm, playing, &midiOutQueue_};
        graph->processSubBlock(ctx, AudioIoView{cleanPtrs, nIn, outPtrs, nOut});
        offset += chunk;
    }

    for (std::uint32_t ch = 0; ch < nOut; ++ch)
    {
        float* buffer = outputs[ch];
        if (buffer == nullptr) continue;
        if (dcBlockerEnabled_)
            applyDcBlocker(buffer, numFrames, dcStates_[ch]);
        else
        {
            for (std::uint32_t i = 0; i < numFrames; ++i)
                buffer[i] = PortBus::sanitizeSample(buffer[i]);
        }
    }

    for (std::size_t pair = 0; pair < limiters_.size(); ++pair)
    {
        const std::size_t chL = pair * 2;
        const std::size_t chR = chL + 1;
        if (chR >= nOut) break;
        if (outputs[chL] != nullptr && outputs[chR] != nullptr)
            limiters_[pair].process(outputs[chL], outputs[chR], static_cast<int>(numFrames));
    }

    audioEpoch_.fetch_add(1, std::memory_order_release);
    inAudioBlock_.store(false, std::memory_order_release);
}

} // namespace abd::axmod::dsp
