#include "Core/ModularSession.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
inline constexpr double kTwoPi = 6.28318530717958647692;
} // namespace

void ModularSession::countModulePorts(spec::ModuleId id, std::uint16_t& numIn, std::uint16_t& numOut) noexcept
{
    const auto& ms = spec::moduleSpec(id);
    numIn = 0;
    numOut = 0;
    for (std::uint16_t i = 0; i < ms.portCount; ++i)
    {
        if (spec::kPorts[ms.firstPort + i].direction == spec::PortDirection::in) ++numIn;
        else ++numOut;
    }
}

void ModularSession::applySpecDefaults(IModuleDsp& mod, spec::ModuleId id) noexcept
{
    const auto& ms = spec::moduleSpec(id);
    for (std::uint16_t i = 0; i < ms.paramCount; ++i)
    {
        const auto& ps = spec::kParams[ms.firstParam + i];
        mod.setParam(ps.id, ps.defaultValue);
    }
}

void ModularSession::prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    diagPhase_ = 0.0;
    engine_.prepare(sampleRate_, maxBlockSize);
}

void ModularSession::reset() noexcept
{
    diagPhase_ = 0.0;
    lastPeakRms_.store(0.0f, std::memory_order_relaxed);
    engine_.reset();
}

void ModularSession::loadDefaultClassicMonoBass()
{
    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {1, spec::ModuleId::midi_cv},
        {2, spec::ModuleId::vco},
        {3, spec::ModuleId::mixer},
        {4, spec::ModuleId::vcf},
        {5, spec::ModuleId::adsr},
        {6, spec::ModuleId::vca},
        {7, spec::ModuleId::vu_scope},
        {8, spec::ModuleId::audio_out},
    };

    const std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false},
        {1, 1, 5, 0, false},
        {2, 0, 3, 0, true},
        {3, 0, 4, 0, false},
        {5, 0, 4, 1, false},
        {5, 0, 6, 1, false},
        {4, 0, 6, 0, false},
        {6, 0, 7, 0, true},
        {7, 0, 8, 0, false},
        {7, 0, 8, 1, false},
    };

    const std::vector<SessionParamInit> params{
        {2, spec::ParamId::vco_coarse, -12.0f},
        {4, spec::ParamId::vcf_cutoff, 620.0f},
        {4, spec::ParamId::vcf_resonance, 0.35f},
        {4, spec::ParamId::vcf_drive, 0.2f},
        {4, spec::ParamId::vcf_cv_amount, 0.65f},
    };

    liveInstances_.clear();
    retiredModules_.clear();
    applyGraph(modules, wires, params, 0, 8);
}

bool ModularSession::applyGraph(const std::vector<std::pair<std::uint32_t, spec::ModuleId>>& moduleSpecs,
                                const std::vector<GraphWireSpec>& wires,
                                const std::vector<SessionParamInit>& initialParams,
                                std::uint32_t audioInKey,
                                std::uint32_t audioOutKey)
{
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> nextMap;
    std::vector<GraphNodeSpec> nodes;
    nodes.reserve(moduleSpecs.size());

    MidiCvModule* nextMidi = nullptr;
    VuScopeModule* nextScope = nullptr;

    for (const auto& [key, mid] : moduleSpecs)
    {
        if (key == 0 || static_cast<std::size_t>(mid) >= spec::kModules.size()) continue;

        std::shared_ptr<IModuleDsp> mod;
        if (const auto it = liveInstances_.find(key); it != liveInstances_.end() && it->second && it->second->id() == mid)
        {
            mod = it->second;
        }
        else
        {
            mod = createWave1Module(mid);
            if (!mod) continue;
            applySpecDefaults(*mod, mid);
            mod->prepare(sampleRate_, static_cast<std::uint32_t>(kSubBlockSize));
        }

        nextMap[key] = mod;
        if (nextMidi == nullptr && mid == spec::ModuleId::midi_cv)
            nextMidi = dynamic_cast<MidiCvModule*>(mod.get());
        if (nextScope == nullptr && mid == spec::ModuleId::vu_scope)
            nextScope = dynamic_cast<VuScopeModule*>(mod.get());

        std::uint16_t numIn = 0;
        std::uint16_t numOut = 0;
        countModulePorts(mid, numIn, numOut);
        nodes.push_back(GraphNodeSpec{key, mid, numIn, numOut, mod});
    }

    auto compiled = CompiledGraph::build(nodes, wires, audioInKey, audioOutKey);
    if (!compiled) return false;

    for (const auto& [oldKey, oldMod] : liveInstances_)
    {
        if (nextMap.find(oldKey) == nextMap.end() && oldMod)
        {
            retiredModules_.push_back(oldMod);
        }
    }

    primaryMidi_.store(nextMidi, std::memory_order_release);
    primaryScope_.store(nextScope, std::memory_order_release);
    audioOutKey_.store(audioOutKey, std::memory_order_relaxed);
    liveInstances_ = std::move(nextMap);

    engine_.publishGraph(std::move(compiled));

    for (const auto& p : initialParams)
    {
        setParam(p.instanceKey, p.param, p.value);
    }
    return true;
}

void ModularSession::reclaimRetired()
{
    if (!inAudioCallback_.load(std::memory_order_acquire))
    {
        engine_.reclaimRetired();
        retiredModules_.clear();
    }
}

bool ModularSession::setParam(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept
{
    const auto idx = static_cast<std::uint16_t>(param);
    if (idx == 0 || idx > spec::kParams.size()) return false;
    return engine_.pushParamChange(instanceKey, param, value);
}

void ModularSession::setMasterLevel(float level01) noexcept
{
    const auto outKey = audioOutKey_.load(std::memory_order_relaxed);
    if (outKey != 0)
    {
        engine_.pushParamChange(outKey, spec::ParamId::audio_out_level, std::clamp(level01, 0.0f, 1.0f));
    }
}

void ModularSession::setTransport(double bpm, bool playing) noexcept
{
    engine_.setTransport(bpm, playing);
}

void ModularSession::setDiagnostic440(bool enabled) noexcept
{
    diagnostic440_.store(enabled, std::memory_order_relaxed);
}

bool ModularSession::pushControlEvent(const SessionControlEvent& ev) noexcept
{
    const std::size_t w = controlWriteIdx_.load(std::memory_order_relaxed);
    const std::size_t r = controlReadIdx_.load(std::memory_order_acquire);
    if ((w - r) >= kControlQueueCap) return false;

    controlQueue_[w & kControlQueueMask] = ev;
    controlWriteIdx_.store(w + 1, std::memory_order_release);
    return true;
}

void ModularSession::drainControlEvents(MidiCvModule* midi) noexcept
{
    std::size_t r = controlReadIdx_.load(std::memory_order_relaxed);
    const std::size_t w = controlWriteIdx_.load(std::memory_order_acquire);
    while (r != w)
    {
        const SessionControlEvent& ev = controlQueue_[r & kControlQueueMask];
        if (midi != nullptr)
        {
            switch (ev.kind)
            {
                case SessionControlEvent::Kind::noteOn:
                    midi->noteOn(ev.note, ev.value);
                    break;
                case SessionControlEvent::Kind::noteOff:
                    midi->noteOff(ev.note);
                    break;
                case SessionControlEvent::Kind::allNotesOff:
                    midi->reset();
                    break;
                case SessionControlEvent::Kind::pitchBend:
                    midi->setPitchBend(ev.value);
                    break;
                case SessionControlEvent::Kind::modWheel:
                    midi->setModWheel(ev.value);
                    break;
            }
        }
        ++r;
    }
    controlReadIdx_.store(r, std::memory_order_release);
}

bool ModularSession::enqueueNoteOn(int midiNote, float velocity01) noexcept
{
    return pushControlEvent(SessionControlEvent{
        SessionControlEvent::Kind::noteOn,
        std::clamp(midiNote, 0, 127),
        std::clamp(velocity01, 0.0f, 1.0f)});
}

bool ModularSession::enqueueNoteOff(int midiNote) noexcept
{
    return pushControlEvent(SessionControlEvent{
        SessionControlEvent::Kind::noteOff,
        std::clamp(midiNote, 0, 127),
        0.0f});
}

bool ModularSession::enqueueAllNotesOff() noexcept
{
    return pushControlEvent(SessionControlEvent{SessionControlEvent::Kind::allNotesOff, 0, 0.0f});
}

bool ModularSession::enqueuePitchBend(float normalizedMinus1To1) noexcept
{
    return pushControlEvent(SessionControlEvent{
        SessionControlEvent::Kind::pitchBend,
        0,
        std::clamp(normalizedMinus1To1, -1.0f, 1.0f)});
}

bool ModularSession::enqueueModWheel(float normalized0To1) noexcept
{
    return pushControlEvent(SessionControlEvent{
        SessionControlEvent::Kind::modWheel,
        0,
        std::clamp(normalized0To1, 0.0f, 1.0f)});
}

void ModularSession::dispatchRealtimeNoteOn(int midiNote, float velocity01) noexcept
{
    if (auto* midi = primaryMidi_.load(std::memory_order_acquire))
    {
        midi->noteOn(midiNote, velocity01);
    }
}

void ModularSession::dispatchRealtimeNoteOff(int midiNote) noexcept
{
    if (auto* midi = primaryMidi_.load(std::memory_order_acquire))
    {
        midi->noteOff(midiNote);
    }
}

void ModularSession::dispatchRealtimeAllNotesOff() noexcept
{
    if (auto* midi = primaryMidi_.load(std::memory_order_acquire))
    {
        midi->reset();
    }
}

void ModularSession::dispatchRealtimePitchBend(float normalizedMinus1To1) noexcept
{
    if (auto* midi = primaryMidi_.load(std::memory_order_acquire))
    {
        midi->setPitchBend(std::clamp(normalizedMinus1To1, -1.0f, 1.0f));
    }
}

void ModularSession::dispatchRealtimeModWheel(float normalized0To1) noexcept
{
    if (auto* midi = primaryMidi_.load(std::memory_order_acquire))
    {
        midi->setModWheel(std::clamp(normalized0To1, 0.0f, 1.0f));
    }
}

void ModularSession::processBlock(const float* inL,
                                  const float* inR,
                                  float* outL,
                                  float* outR,
                                  std::uint32_t numFrames) noexcept
{
    if (outL == nullptr || outR == nullptr || numFrames == 0) return;

    drainControlEvents(primaryMidi_.load(std::memory_order_acquire));
    engine_.processBlock(inL, inR, outL, outR, numFrames);

    if (diagnostic440_.load(std::memory_order_relaxed))
    {
        const double phaseInc = kTwoPi * 440.0 / std::max(1000.0, sampleRate_);
        for (std::uint32_t i = 0; i < numFrames; ++i)
        {
            const float tone = 0.125f * static_cast<float>(std::sin(diagPhase_));
            outL[i] = std::clamp(outL[i] + tone, -0.98f, 0.98f);
            outR[i] = std::clamp(outR[i] + tone, -0.98f, 0.98f);
            diagPhase_ += phaseInc;
            if (diagPhase_ >= kTwoPi) diagPhase_ -= kTwoPi;
        }
    }

    double sumSq = 0.0;
    for (std::uint32_t i = 0; i < numFrames; ++i)
    {
        const double l = static_cast<double>(outL[i]);
        const double r = static_cast<double>(outR[i]);
        sumSq += 0.5 * (l * l + r * r);
    }
    const float blockRms = static_cast<float>(std::sqrt(sumSq / static_cast<double>(numFrames)));
    const float prevPeak = lastPeakRms_.load(std::memory_order_relaxed);
    lastPeakRms_.store(std::max(blockRms, prevPeak * 0.88f), std::memory_order_relaxed);
}

float ModularSession::peakRms() const noexcept
{
    float peak = lastPeakRms_.load(std::memory_order_relaxed);
    if (auto* scope = primaryScope_.load(std::memory_order_acquire))
    {
        peak = std::max(peak, scope->peakRms());
    }
    return peak;
}

std::size_t ModularSession::readScope(float* dst, std::size_t maxSamples) const noexcept
{
    if (dst == nullptr || maxSamples == 0) return 0;
    if (auto* scope = primaryScope_.load(std::memory_order_acquire))
    {
        return scope->readScope(dst, maxSamples);
    }
    return 0;
}

} // namespace abd::axmod::dsp
