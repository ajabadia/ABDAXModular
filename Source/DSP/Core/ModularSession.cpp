#include "Core/ModularSession.h"
#include "Modules/Wave2Modules.h"
#include "Modules/Wave31AnalysisModules.h"

#include <algorithm>
#include <cmath>
#include <cstring>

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
                                std::uint32_t audioOutKey,
                                const std::vector<MidiRouteSpec>& midiRoutes,
                                const std::vector<AudioBusPairSpec>& audioBuses,
                                const std::vector<MidiRouteSpec>& midiOutRoutes,
                                const std::vector<std::uint32_t>& bypassedKeys)
{
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> nextMap;
    std::vector<GraphNodeSpec> nodes;
    nodes.reserve(moduleSpecs.size());

    VuScopeModule* nextScope = nullptr;
    TunerModule* nextTuner = nullptr;
    CvMeterModule* nextCvMeter = nullptr;
    DualScopeModule* nextDualScope = nullptr;
    FftAnalyzerModule* nextFft = nullptr;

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
            if (mid == spec::ModuleId::user_sampler)
            {
                if (const auto sit = liveSamples_.find(key); sit != liveSamples_.end() && sit->second)
                {
                    if (auto* sampler = dynamic_cast<UserSamplerModule*>(mod.get()))
                        sampler->setSamplePointer(sit->second.get());
                }
            }
            else if (mid == spec::ModuleId::quantizer)
            {
                if (const auto tit = liveTunings_.find(key); tit != liveTunings_.end())
                {
                    if (auto* quant = dynamic_cast<QuantizerModule*>(mod.get()))
                        quant->setTuningTable(tit->second.data());
                }
            }
            // Al reconstruir el grafo el texto se reaplica a la instancia nueva.
            applyTextParamsTo(mid, key, *mod);
        }

        nextMap[key] = mod;
        if (nextScope == nullptr && mid == spec::ModuleId::vu_scope)
            nextScope = dynamic_cast<VuScopeModule*>(mod.get());
        if (nextTuner == nullptr && mid == spec::ModuleId::tuner)
            nextTuner = dynamic_cast<TunerModule*>(mod.get());
        if (nextCvMeter == nullptr && mid == spec::ModuleId::cv_meter)
            nextCvMeter = dynamic_cast<CvMeterModule*>(mod.get());
        if (nextDualScope == nullptr && mid == spec::ModuleId::dual_scope)
            nextDualScope = dynamic_cast<DualScopeModule*>(mod.get());
        if (nextFft == nullptr && mid == spec::ModuleId::fft_analyzer)
            nextFft = dynamic_cast<FftAnalyzerModule*>(mod.get());

        std::uint16_t numIn = 0;
        std::uint16_t numOut = 0;
        countModulePorts(mid, numIn, numOut);
        const bool isBypassed = std::find(bypassedKeys.begin(), bypassedKeys.end(), key) != bypassedKeys.end();
        nodes.push_back(GraphNodeSpec{key, mid, numIn, numOut, mod, isBypassed});
    }

    auto compiled = CompiledGraph::build(nodes, wires, audioInKey, audioOutKey, midiRoutes, audioBuses, midiOutRoutes);
    if (!compiled) return false;

    for (const auto& [oldKey, oldMod] : liveInstances_)
    {
        if (nextMap.find(oldKey) == nextMap.end() && oldMod)
        {
            retiredModules_.push_back(oldMod);
        }
    }

    primaryScope_.store(nextScope, std::memory_order_release);
    primaryTuner_.store(nextTuner, std::memory_order_release);
    primaryCvMeter_.store(nextCvMeter, std::memory_order_release);
    primaryDualScope_.store(nextDualScope, std::memory_order_release);
    primaryFft_.store(nextFft, std::memory_order_release);
    audioOutKey_.store(audioOutKey, std::memory_order_relaxed);
    liveInstances_ = std::move(nextMap);

    for (auto& slot : textSlots_)
    {
        if (slot.instanceKey != 0 && liveInstances_.find(slot.instanceKey) == liveInstances_.end())
            slot = TextParamSlot{};
    }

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
        retiredSamples_.clear();
    }
}

bool ModularSession::setModuleTuning(std::uint32_t instanceKey, const float* table128, std::size_t count)
{
    if (instanceKey == 0) return false;
    if (table128 == nullptr || count < 128)
    {
        liveTunings_.erase(instanceKey);
        if (const auto it = liveInstances_.find(instanceKey); it != liveInstances_.end())
        {
            if (auto* quant = dynamic_cast<QuantizerModule*>(it->second.get()))
                quant->resetTuningTable();
        }
        return true;
    }
    auto& arr = liveTunings_[instanceKey];
    for (std::size_t i = 0; i < 128; ++i) arr[i] = table128[i];
    if (const auto it = liveInstances_.find(instanceKey); it != liveInstances_.end())
    {
        if (auto* quant = dynamic_cast<QuantizerModule*>(it->second.get()))
            quant->setTuningTable(arr.data());
    }
    return true;
}

bool ModularSession::setModuleSample(std::uint32_t instanceKey,
                                     const float* left,
                                     const float* right,
                                     std::size_t numFrames,
                                     double sampleRate)
{
    if (instanceKey == 0 || left == nullptr || numFrames == 0) return false;
    auto data = std::make_shared<UserSampleData>();
    data->sampleRate = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    data->left.assign(left, left + numFrames);
    if (right != nullptr)
        data->right.assign(right, right + numFrames);
    else
        data->right = data->left;

    if (const auto prev = liveSamples_.find(instanceKey); prev != liveSamples_.end() && prev->second)
        retiredSamples_.push_back(prev->second);
    liveSamples_[instanceKey] = data;

    if (const auto it = liveInstances_.find(instanceKey); it != liveInstances_.end() && it->second)
    {
        if (auto* sampler = dynamic_cast<UserSamplerModule*>(it->second.get()))
            sampler->setSamplePointer(data.get());
    }
    reclaimRetired();
    return true;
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

bool ModularSession::pushControlEvent(const MidiEvent& ev) noexcept
{
    const std::size_t w = controlWriteIdx_.load(std::memory_order_relaxed);
    const std::size_t r = controlReadIdx_.load(std::memory_order_acquire);
    if ((w - r) >= kControlQueueCap) return false;

    controlQueue_[w & kControlQueueMask] = ev;
    controlWriteIdx_.store(w + 1, std::memory_order_release);
    return true;
}

void ModularSession::drainControlEvents() noexcept
{
    std::size_t r = controlReadIdx_.load(std::memory_order_relaxed);
    const std::size_t w = controlWriteIdx_.load(std::memory_order_acquire);
    while (r != w)
    {
        engine_.dispatchMidiEvent(controlQueue_[r & kControlQueueMask]);
        ++r;
    }
    controlReadIdx_.store(r, std::memory_order_release);
}

bool ModularSession::enqueueNoteOn(int midiNote, float velocity01, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    return pushControlEvent(MidiEvent{
        MidiEvent::Kind::noteOn,
        std::clamp(midiNote, 0, 127),
        0,
        std::clamp(velocity01, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

bool ModularSession::enqueueNoteOff(int midiNote, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    return pushControlEvent(MidiEvent{
        MidiEvent::Kind::noteOff,
        std::clamp(midiNote, 0, 127),
        0,
        0.0f,
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

bool ModularSession::enqueueAllNotesOff() noexcept
{
    return pushControlEvent(MidiEvent{});
}

bool ModularSession::enqueuePitchBend(float normalizedMinus1To1, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    return pushControlEvent(MidiEvent{
        MidiEvent::Kind::pitchBend,
        0,
        0,
        std::clamp(normalizedMinus1To1, -1.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

bool ModularSession::enqueueModWheel(float normalized0To1, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    return pushControlEvent(MidiEvent{
        MidiEvent::Kind::modWheel,
        0,
        1,
        std::clamp(normalized0To1, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

bool ModularSession::enqueueControlChange(int controller, float value01, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    return pushControlEvent(MidiEvent{
        MidiEvent::Kind::controlChange,
        0,
        std::clamp(controller, 0, 127),
        std::clamp(value01, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::dispatchRealtimeNoteOn(int midiNote, float velocity01, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{
        MidiEvent::Kind::noteOn,
        std::clamp(midiNote, 0, 127),
        0,
        std::clamp(velocity01, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::dispatchRealtimeNoteOff(int midiNote, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{
        MidiEvent::Kind::noteOff,
        std::clamp(midiNote, 0, 127),
        0,
        0.0f,
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::dispatchRealtimeAllNotesOff() noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{});
}

void ModularSession::dispatchRealtimePitchBend(float normalizedMinus1To1, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{
        MidiEvent::Kind::pitchBend,
        0,
        0,
        std::clamp(normalizedMinus1To1, -1.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::dispatchRealtimeModWheel(float normalized0To1, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{
        MidiEvent::Kind::modWheel,
        0,
        1,
        std::clamp(normalized0To1, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::dispatchRealtimeControlChange(int controller, float value01, std::uint64_t portHash, std::uint16_t channel) noexcept
{
    engine_.dispatchMidiEvent(MidiEvent{
        MidiEvent::Kind::controlChange,
        0,
        std::clamp(controller, 0, 127),
        std::clamp(value01, 0.0f, 1.0f),
        portHash,
        std::min<std::uint16_t>(channel, 16)});
}

void ModularSession::processBlock(const float* inL,
                                  const float* inR,
                                  float* outL,
                                  float* outR,
                                  std::uint32_t numFrames) noexcept
{
    const float* inputs[2] {inL, inR};
    float* outputs[2] {outL, outR};
    processBlock(inputs, (inL != nullptr && inR != nullptr) ? 2u : 0u, outputs, 2u, numFrames);
}

void ModularSession::processBlock(const float* const* inputs,
                                  std::uint32_t numInputs,
                                  float* const* outputs,
                                  std::uint32_t numOutputs,
                                  std::uint32_t numFrames) noexcept
{
    if (outputs == nullptr || numOutputs == 0 || numFrames == 0) return;

    drainControlEvents();
    engine_.processBlock(inputs, numInputs, outputs, numOutputs, numFrames);

    float* outL = outputs[0];
    float* outR = numOutputs > 1 ? outputs[1] : nullptr;
    if (outL == nullptr || outR == nullptr) return;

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

bool ModularSession::readTunerTelemetry(float& freqHz, float& cents, std::int32_t& midiNote) const noexcept
{
    if (auto* tuner = primaryTuner_.load(std::memory_order_acquire))
    {
        const auto t = tuner->readTelemetry();
        freqHz = t.freqHz;
        cents = t.cents;
        midiNote = t.midiNote;
        return t.active;
    }
    return false;
}

bool ModularSession::readCvMeterTelemetry(float& currentV, float& minV, float& maxV, float& peakToPeakV, std::int32_t& mode) const noexcept
{
    if (auto* meter = primaryCvMeter_.load(std::memory_order_acquire))
    {
        const auto t = meter->readTelemetry();
        currentV = t.currentV;
        minV = t.minV;
        maxV = t.maxV;
        peakToPeakV = t.peakToPeakV;
        mode = t.mode;
        return true;
    }
    return false;
}

std::size_t ModularSession::readDualScope(float* dstA, float* dstB, std::size_t maxSamples, int& outMode, float& outGain) const noexcept
{
    if (auto* ds = primaryDualScope_.load(std::memory_order_acquire))
        return ds->readDualScope(dstA, dstB, maxSamples, outMode, outGain);
    return 0;
}

std::size_t ModularSession::readFftSamples(float* dst, std::size_t maxSamples, float& outGain) const noexcept
{
    if (auto* fft = primaryFft_.load(std::memory_order_acquire))
        return fft->readFftSamples(dst, maxSamples, outGain);
    return 0;
}

void ModularSession::copyTextParam(char* dst, std::size_t capacity, const char* src) noexcept
{
    if (dst == nullptr || capacity == 0) return;
    std::size_t n = 0;
    if (src != nullptr)
    {
        while (n + 1 < capacity && src[n] != '\0') ++n;
        if (n > 0) std::memcpy(dst, src, n);
    }
    dst[n] = '\0';
}

ModularSession::TextParamSlot* ModularSession::findTextSlot(std::uint32_t instanceKey, spec::TextParamId param) noexcept
{
    for (auto& slot : textSlots_)
    {
        if (slot.instanceKey == instanceKey && slot.param == param) return &slot;
    }
    return nullptr;
}

const ModularSession::TextParamSlot* ModularSession::findTextSlot(std::uint32_t instanceKey, spec::TextParamId param) const noexcept
{
    for (const auto& slot : textSlots_)
    {
        if (slot.instanceKey == instanceKey && slot.param == param) return &slot;
    }
    return nullptr;
}

bool ModularSession::setTextParam(std::uint32_t instanceKey, spec::TextParamId param, const char* text) noexcept
{
    if (instanceKey == 0 || text == nullptr) return false;
    const auto index = static_cast<std::size_t>(param);
    if (index == 0 || index > spec::kTextParams.size()) return false;
    const auto& textSpec = spec::kTextParams[index - 1];
    const auto it = liveInstances_.find(instanceKey);
    if (it == liveInstances_.end() || !it->second || it->second->id() != textSpec.module) return false;

    auto* slot = findTextSlot(instanceKey, param);
    if (slot == nullptr)
    {
        for (auto& candidate : textSlots_)
        {
            if (candidate.instanceKey == 0) { slot = &candidate; break; }
        }
    }
    if (slot == nullptr) return false;

    slot->instanceKey = instanceKey;
    slot->param = param;
    copyTextParam(slot->text.data(), slot->text.size(), text);
    it->second->setTextParam(param, slot->text.data());
    return true;
}

const char* ModularSession::textParam(std::uint32_t instanceKey, spec::TextParamId param) const noexcept
{
    const auto* slot = findTextSlot(instanceKey, param);
    return slot != nullptr ? slot->text.data() : "";
}

void ModularSession::applyTextParamsTo(spec::ModuleId module, std::uint32_t instanceKey, IModuleDsp& mod) noexcept
{
    for (const auto& textSpec : spec::kTextParams)
    {
        if (textSpec.module != module) continue;
        if (const auto* slot = findTextSlot(instanceKey, textSpec.id))
            mod.setTextParam(textSpec.id, slot->text.data());
    }
}

} // namespace abd::axmod::dsp
