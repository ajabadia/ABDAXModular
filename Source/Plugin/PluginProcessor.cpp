#include "Plugin/PluginProcessor.h"
#include "Plugin/PluginEditor.h"

#include <algorithm>
#include <cmath>
#include <cstring>
#include <string>
#include <unordered_map>
#include <utility>
#include <vector>

namespace abd::axmod::plugin {

namespace {

struct ScopedAudioCallback
{
    dsp::ModularSession& session;
    explicit ScopedAudioCallback(dsp::ModularSession& s) noexcept : session(s) { session.beginAudioCallback(); }
    ~ScopedAudioCallback() noexcept { session.endAudioCallback(); }
};

} // namespace

AbdmAudioProcessor::AbdmAudioProcessor()
    : AudioProcessor(BusesProperties()
          .withInput("Main In 1-2", juce::AudioChannelSet::stereo(), true)
          .withOutput("Main Out 1-2", juce::AudioChannelSet::stereo(), true)
          .withInput("Aux In 3-4", juce::AudioChannelSet::stereo(), false)
          .withOutput("Aux Out 3-4", juce::AudioChannelSet::stereo(), false)
          .withInput("Aux In 5-6", juce::AudioChannelSet::stereo(), false)
          .withOutput("Aux Out 5-6", juce::AudioChannelSet::stereo(), false)
          .withInput("Aux In 7-8", juce::AudioChannelSet::stereo(), false)
          .withOutput("Aux Out 7-8", juce::AudioChannelSet::stereo(), false)),
      apvts_(*this, nullptr, "PARAMETERS", createParameterLayout())
{
    apvts_.addParameterListener("master_level", this);
    apvts_.addParameterListener("pitch_bend", this);
    apvts_.addParameterListener("mod_wheel", this);
    apvts_.addParameterListener("diagnostic_440", this);
    for (int i = 1; i <= static_cast<int>(core::kMacroCount); ++i)
    {
        apvts_.addParameterListener("macro_" + juce::String(i), this);
    }

    session_.prepare(48000.0, 512);
    session_.loadDefaultClassicMonoBass();
    session_.setMasterLevel(apvts_.getRawParameterValue("master_level")->load());

    systemSettings_.loadFromDisk();
    if (!systemSettings_.workingDirectory.empty())
    {
        core::AbdmSystemSettings::ensureWorkingDirScaffold(systemSettings_.workingDirectory);
    }
}

void AbdmAudioProcessor::updateSystemSettings(const core::AbdmSystemSettings& next)
{
    const juce::ScopedLock sl(stateLock_);
    systemSettings_ = next;
    if (systemSettings_.locale != "es" && systemSettings_.locale != "en") systemSettings_.locale = "es";
    if (systemSettings_.colorScheme != "dark" && systemSettings_.colorScheme != "light") systemSettings_.colorScheme = "dark";
    if (!systemSettings_.workingDirectory.empty())
    {
        core::AbdmSystemSettings::ensureWorkingDirScaffold(systemSettings_.workingDirectory);
    }
    systemSettings_.saveToDisk();
}

void AbdmAudioProcessor::setHardwareMidiInput(const juce::String& deviceId)
{
    if (!isStandaloneApp()) return;
    if (hardwareMidiInput_ != nullptr)
    {
        hardwareMidiInput_->stop();
        hardwareMidiInput_.reset();
    }
    activeMidiInputId_.clear();
    if (deviceId.isEmpty()) return;

    if (auto opened = juce::MidiInput::openDevice(deviceId, this))
    {
        hardwareMidiInput_ = std::move(opened);
        activeMidiInputId_ = deviceId;
        hardwareMidiInput_->start();
    }
}

void AbdmAudioProcessor::handleIncomingMidiMessage(juce::MidiInput* source, const juce::MidiMessage& message)
{
    const juce::String portId = source != nullptr ? source->getIdentifier() : juce::String();
    const juce::String portName = source != nullptr ? source->getName() : juce::String();
    const std::uint64_t portHash = dsp::hashPortId(portId.toStdString());
    const auto channel = static_cast<std::uint16_t>(std::clamp(message.getChannel(), 1, 16));

    if (message.isNoteOn())
        session_.enqueueNoteOn(message.getNoteNumber(), message.getFloatVelocity(), portHash, channel);
    else if (message.isNoteOff())
        session_.enqueueNoteOff(message.getNoteNumber(), portHash, channel);
    else if (message.isAllNotesOff() || message.isAllSoundOff())
        session_.enqueueAllNotesOff();
    else if (message.isPitchWheel())
        session_.enqueuePitchBend((static_cast<float>(message.getPitchWheelValue()) - 8192.0f) / 8192.0f, portHash, channel);
    else if (message.isController())
    {
        const int cc = message.getControllerNumber();
        const float value01 = static_cast<float>(message.getControllerValue()) / 127.0f;
        pushHardwareMidiCc(channel, cc, value01, portHash, portId, portName);
        session_.enqueueControlChange(cc, value01, portHash, channel);
    }
}

void AbdmAudioProcessor::pushHardwareMidiCc(std::uint16_t channel,
                                            int controller,
                                            float value01,
                                            std::uint64_t portHash,
                                            const juce::String& portId,
                                            const juce::String& portName) noexcept
{
    const std::size_t w = midiCcWriteIdx_.load(std::memory_order_relaxed);
    const std::size_t r = midiCcReadIdx_.load(std::memory_order_acquire);
    if ((w - r) >= kMidiCcQueueCap) return;

    auto& ev = midiCcQueue_[w & kMidiCcQueueMask];
    ev.channel = channel;
    ev.controller = static_cast<std::uint8_t>(std::clamp(controller, 0, 127));
    ev.value01 = std::clamp(value01, 0.0f, 1.0f);
    ev.portHash = portHash;

    auto copyText = [](std::array<char, 96>& dst, const juce::String& text) noexcept
    {
        const auto* utf8 = text.toRawUTF8();
        const std::size_t len = std::min<std::size_t>(std::strlen(utf8), dst.size() - 1);
        std::memcpy(dst.data(), utf8, len);
        dst[len] = '\0';
    };
    copyText(ev.portId, portId);
    copyText(ev.portName, portName);

    midiCcWriteIdx_.store(w + 1, std::memory_order_release);
}

std::size_t AbdmAudioProcessor::drainHardwareMidiCc(MidiCcEvent* dst, std::size_t maxEvents) noexcept
{
    if (dst == nullptr || maxEvents == 0) return 0;
    std::size_t r = midiCcReadIdx_.load(std::memory_order_relaxed);
    const std::size_t w = midiCcWriteIdx_.load(std::memory_order_acquire);
    std::size_t count = 0;
    while (r != w && count < maxEvents)
    {
        dst[count++] = midiCcQueue_[r & kMidiCcQueueMask];
        ++r;
    }
    midiCcReadIdx_.store(r, std::memory_order_release);
    return count;
}

std::size_t AbdmAudioProcessor::drainMidiOutActivity(std::uint32_t* dst, std::size_t maxEvents) noexcept
{
    if (dst == nullptr || maxEvents == 0) return 0;
    std::size_t r = midiOutActivityReadIdx_.load(std::memory_order_relaxed);
    const std::size_t w = midiOutActivityWriteIdx_.load(std::memory_order_acquire);
    std::size_t count = 0;
    while (r != w && count < maxEvents)
    {
        dst[count++] = midiOutActivityQueue_[r & kMidiOutActivityMask];
        ++r;
    }
    midiOutActivityReadIdx_.store(r, std::memory_order_release);
    return count;
}

void AbdmAudioProcessor::setHardwareMidiOutputs(const std::vector<MidiOutputRoute>& routes)
{
    if (!isStandaloneApp()) return;
    const juce::SpinLock::ScopedLockType lock(hardwareMidiOutLock_);
    std::array<bool, kHardwareMidiOutputs> used{};
    for (const auto& route : routes)
    {
        juce::String deviceId = route.deviceId;
        if (route.portHash == 0)
        {
            if (deviceId != "*") continue;
            const auto devices = juce::MidiOutput::getAvailableDevices();
            if (devices.isEmpty()) continue;
            deviceId = devices[0].identifier;
        }
        if (deviceId.isEmpty()) continue;
        int slot = -1;
        for (std::size_t i = 0; i < kHardwareMidiOutputs; ++i)
        {
            if (hardwareMidiOutputs_[i] != nullptr && hardwareMidiOutputIds_[i] == deviceId)
            {
                slot = static_cast<int>(i);
                break;
            }
            if (slot < 0 && hardwareMidiOutputs_[i] == nullptr) slot = static_cast<int>(i);
        }
        if (slot < 0) continue;
        auto& output = hardwareMidiOutputs_[static_cast<std::size_t>(slot)];
        if (output == nullptr || hardwareMidiOutputIds_[static_cast<std::size_t>(slot)] != deviceId)
        {
            output = juce::MidiOutput::openDevice(deviceId);
            if (output == nullptr) continue;
            hardwareMidiOutputIds_[static_cast<std::size_t>(slot)] = deviceId;
        }
        hardwareMidiOutputHashes_[static_cast<std::size_t>(slot)] = route.portHash;
        used[static_cast<std::size_t>(slot)] = true;
    }
    for (std::size_t i = 0; i < kHardwareMidiOutputs; ++i)
    {
        if (!used[i])
        {
            hardwareMidiOutputs_[i].reset();
            hardwareMidiOutputIds_[i].clear();
            hardwareMidiOutputHashes_[i] = 0;
        }
    }
}

AbdmAudioProcessor::~AbdmAudioProcessor()
{
    if (hardwareMidiInput_ != nullptr)
    {
        hardwareMidiInput_->stop();
        hardwareMidiInput_.reset();
    }
    {
        const juce::SpinLock::ScopedLockType lock(hardwareMidiOutLock_);
        for (auto& output : hardwareMidiOutputs_) output.reset();
    }
    apvts_.removeParameterListener("master_level", this);
    apvts_.removeParameterListener("pitch_bend", this);
    apvts_.removeParameterListener("mod_wheel", this);
    apvts_.removeParameterListener("diagnostic_440", this);
    for (int i = 1; i <= static_cast<int>(core::kMacroCount); ++i)
    {
        apvts_.removeParameterListener("macro_" + juce::String(i), this);
    }
}

juce::AudioProcessorValueTreeState::ParameterLayout AbdmAudioProcessor::createParameterLayout()
{
    std::vector<std::unique_ptr<juce::RangedAudioParameter>> params;
    params.reserve(24);

    for (int i = 1; i <= 20; ++i)
    {
        params.push_back(std::make_unique<juce::AudioParameterFloat>(
            juce::ParameterID("macro_" + juce::String(i), 1),
            "Macro " + juce::String(i),
            juce::NormalisableRange<float>(0.0f, 1.0f, 0.001f),
            0.0f));
    }

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID("master_level", 1),
        "Master Level",
        juce::NormalisableRange<float>(0.0f, 1.0f, 0.001f),
        0.85f));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID("pitch_bend", 1),
        "Pitch Bend",
        juce::NormalisableRange<float>(-1.0f, 1.0f, 0.001f),
        0.0f));

    params.push_back(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID("mod_wheel", 1),
        "Mod Wheel",
        juce::NormalisableRange<float>(0.0f, 1.0f, 0.001f),
        0.0f));

    params.push_back(std::make_unique<juce::AudioParameterBool>(
        juce::ParameterID("diagnostic_440", 1),
        "Diagnostic 440 Hz",
        false));

    return {params.begin(), params.end()};
}

void AbdmAudioProcessor::prepareToPlay(double sampleRate, int samplesPerBlock)
{
    session_.prepare(sampleRate, static_cast<std::uint32_t>(std::max(1, samplesPerBlock)));
}

void AbdmAudioProcessor::releaseResources()
{
    session_.reset();
}

bool AbdmAudioProcessor::isBusesLayoutSupported(const BusesLayout& layouts) const
{
    if (layouts.getMainOutputChannelSet() != juce::AudioChannelSet::stereo())
        return false;

    auto isStereoOrDisabled = [](const juce::AudioChannelSet& set)
    {
        return set == juce::AudioChannelSet::stereo() || set.isDisabled();
    };

    for (const auto& set : layouts.inputBuses)
        if (!isStereoOrDisabled(set)) return false;
    for (const auto& set : layouts.outputBuses)
        if (!isStereoOrDisabled(set)) return false;
    return true;
}

void AbdmAudioProcessor::parameterChanged(const juce::String& parameterID, float newValue)
{
    if (parameterID == "master_level")
    {
        session_.setMasterLevel(newValue);
    }
    else if (parameterID == "pitch_bend")
    {
        session_.enqueuePitchBend(newValue);
    }
    else if (parameterID == "mod_wheel")
    {
        session_.enqueueModWheel(newValue);
    }
    else if (parameterID == "diagnostic_440")
    {
        session_.setDiagnostic440(newValue >= 0.5f);
    }
    else if (parameterID.startsWith("macro_"))
    {
        const int idx = parameterID.substring(6).getIntValue() - 1;
        if (idx >= 0 && idx < static_cast<int>(core::kMacroCount))
        {
            const auto target = macroTargets_.getTarget(static_cast<std::size_t>(idx));
            if (target.instanceKey != 0 && target.paramId != 0)
            {
                if (const auto* spec = core::findParamSpec(static_cast<spec::ParamId>(target.paramId)))
                {
                    session_.setParam(target.instanceKey, spec->id, core::denormalizeParam(*spec, newValue));
                }
                if (!updatingMacroFromUi_)
                {
                    macroTargets_.markDirtyUi(static_cast<std::size_t>(idx));
                }
            }
        }
    }
}

void AbdmAudioProcessor::assignMacroTarget(int oneBasedIndex, std::uint32_t instanceKey, std::uint32_t paramIdEnum, float initialNorm01)
{
    if (oneBasedIndex < 1 || oneBasedIndex > static_cast<int>(core::kMacroCount)) return;
    const auto safeParam = paramIdEnum <= spec::kParams.size() ? static_cast<std::uint16_t>(paramIdEnum) : std::uint16_t{0};
    macroTargets_.setTarget(static_cast<std::size_t>(oneBasedIndex - 1), instanceKey, safeParam);
    if (instanceKey != 0 && safeParam != 0 && initialNorm01 >= 0.0f)
    {
        setMacroValueFromUi(oneBasedIndex, initialNorm01);
    }
}

void AbdmAudioProcessor::setMacroValueFromUi(int oneBasedIndex, float norm01)
{
    if (oneBasedIndex < 1 || oneBasedIndex > static_cast<int>(core::kMacroCount)) return;
    if (auto* param = apvts_.getParameter("macro_" + juce::String(oneBasedIndex)))
    {
        updatingMacroFromUi_ = true;
        param->setValueNotifyingHost(std::clamp(norm01, 0.0f, 1.0f));
        updatingMacroFromUi_ = false;
    }
}

void AbdmAudioProcessor::drainMacroUiUpdates(std::vector<MacroUiUpdate>& out)
{
    out.clear();
    const auto mask = macroTargets_.consumeDirtyUiMask();
    if (mask == 0) return;
    for (std::size_t i = 0; i < core::kMacroCount; ++i)
    {
        if ((mask & (std::uint32_t{1} << i)) == 0) continue;
        const auto target = macroTargets_.getTarget(i);
        if (target.instanceKey == 0 || target.paramId == 0) continue;
        const auto* spec = core::findParamSpec(static_cast<spec::ParamId>(target.paramId));
        if (spec == nullptr) continue;
        const auto* raw = apvts_.getRawParameterValue("macro_" + juce::String(static_cast<int>(i + 1)));
        const float norm = raw != nullptr ? raw->load() : 0.0f;
        out.push_back(MacroUiUpdate{static_cast<int>(i + 1), target.instanceKey, target.paramId, core::denormalizeParam(*spec, norm), norm});
    }
}

bool AbdmAudioProcessor::enqueueUiNoteOn(int midiNote, float velocity01) noexcept
{
    return session_.enqueueNoteOn(midiNote, velocity01);
}

bool AbdmAudioProcessor::enqueueUiNoteOff(int midiNote) noexcept
{
    return session_.enqueueNoteOff(midiNote);
}

bool AbdmAudioProcessor::enqueueUiAllNotesOff() noexcept
{
    return session_.enqueueAllNotesOff();
}

bool AbdmAudioProcessor::enqueueUiPitchBend(float normalizedMinus1To1) noexcept
{
    return session_.enqueuePitchBend(normalizedMinus1To1);
}

bool AbdmAudioProcessor::enqueueUiModWheel(float normalized0To1) noexcept
{
    return session_.enqueueModWheel(normalized0To1);
}

bool AbdmAudioProcessor::setModuleParam(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept
{
    if (paramIdEnum == 0 || paramIdEnum > spec::kParams.size()) return false;
    return session_.setParam(instanceKey, static_cast<spec::ParamId>(paramIdEnum), value);
}

void AbdmAudioProcessor::setTransport(double bpm, bool playing) noexcept
{
    session_.setTransport(bpm, playing);
}

void AbdmAudioProcessor::setDiagnostic440(bool enabled) noexcept
{
    session_.setDiagnostic440(enabled);
    if (auto* param = apvts_.getParameter("diagnostic_440"))
    {
        param->setValueNotifyingHost(enabled ? 1.0f : 0.0f);
    }
}

void AbdmAudioProcessor::processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midiMessages)
{
    juce::ScopedNoDenormals noDenormals;
    ScopedAudioCallback guard(session_);

    const int numSamples = buffer.getNumSamples();
    if (numSamples <= 0) return;

    if (auto* currentPlayHead = getPlayHead())
    {
        if (const auto pos = currentPlayHead->getPosition())
        {
            session_.setTransport(pos->getBpm().orFallback(120.0), pos->getIsPlaying());
        }
    }

    for (const auto meta : midiMessages)
    {
        const auto msg = meta.getMessage();
        const auto channel = static_cast<std::uint16_t>(std::clamp(msg.getChannel(), 0, 16));
        if (msg.isNoteOn())
        {
            session_.dispatchRealtimeNoteOn(msg.getNoteNumber(), msg.getFloatVelocity(), 0, channel);
        }
        else if (msg.isNoteOff())
        {
            session_.dispatchRealtimeNoteOff(msg.getNoteNumber(), 0, channel);
        }
        else if (msg.isAllNotesOff() || msg.isAllSoundOff())
        {
            session_.dispatchRealtimeAllNotesOff();
        }
        else if (msg.isPitchWheel())
        {
            const float bend = (static_cast<float>(msg.getPitchWheelValue()) - 8192.0f) / 8192.0f;
            session_.dispatchRealtimePitchBend(bend, 0, channel);
        }
        else if (msg.isController())
        {
            const int cc = msg.getControllerNumber();
            const float value01 = static_cast<float>(msg.getControllerValue()) / 127.0f;
            session_.dispatchRealtimeControlChange(cc, value01, 0, channel);
            if (cc == 120 || cc == 123)
            {
                session_.dispatchRealtimeAllNotesOff();
            }
        }
    }

    // La entrada del host no es MIDI Thru: solo midi_out debe escribir en la salida.
    midiMessages.clear();

    std::array<const float*, dsp::kMaxAudioChannels> inputChannels{};
    std::array<float*, dsp::kMaxAudioChannels> outputChannels{};

    auto mapInputBuses = [&]()
    {
        const int busCount = getBusCount(true);
        for (int busIndex = 0; busIndex < busCount; ++busIndex)
        {
            const auto* bus = getBus(true, busIndex);
            if (bus == nullptr || !bus->isEnabled() || bus->getNumberOfChannels() != 2) continue;
            for (int chInBus = 0; chInBus < 2; ++chInBus)
            {
                const int logical = busIndex * 2 + chInBus;
                if (logical >= static_cast<int>(dsp::kMaxAudioChannels)) continue;
                const int bufferIndex = getChannelIndexInProcessBlockBuffer(true, busIndex, chInBus);
                if (bufferIndex < 0 || bufferIndex >= buffer.getNumChannels()) continue;
                inputChannels[static_cast<std::size_t>(logical)] = buffer.getReadPointer(bufferIndex);
            }
        }
    };

    auto mapOutputBuses = [&]()
    {
        const int busCount = getBusCount(false);
        for (int busIndex = 0; busIndex < busCount; ++busIndex)
        {
            const auto* bus = getBus(false, busIndex);
            if (bus == nullptr || !bus->isEnabled() || bus->getNumberOfChannels() != 2) continue;
            for (int chInBus = 0; chInBus < 2; ++chInBus)
            {
                const int logical = busIndex * 2 + chInBus;
                if (logical >= static_cast<int>(dsp::kMaxAudioChannels)) continue;
                const int bufferIndex = getChannelIndexInProcessBlockBuffer(false, busIndex, chInBus);
                if (bufferIndex < 0 || bufferIndex >= buffer.getNumChannels()) continue;
                outputChannels[static_cast<std::size_t>(logical)] = buffer.getWritePointer(bufferIndex);
            }
        }
    };

    mapInputBuses();
    mapOutputBuses();

    for (auto* out : outputChannels)
    {
        if (out != nullptr) juce::FloatVectorOperations::clear(out, numSamples);
    }

    session_.processBlock(inputChannels.data(),
                          static_cast<std::uint32_t>(inputChannels.size()),
                          outputChannels.data(),
                          static_cast<std::uint32_t>(outputChannels.size()),
                          static_cast<std::uint32_t>(numSamples));

    std::array<dsp::MidiEvent, 128> midiOutEvents{};
    for (;;)
    {
        const std::size_t count = session_.drainMidiOut(midiOutEvents.data(), midiOutEvents.size());
        if (count == 0) break;
        for (std::size_t i = 0; i < count; ++i)
        {
            const auto& event = midiOutEvents[i];
            const int channel = event.channel > 0 ? event.channel : 1;
            const int note = std::clamp(event.note, 0, 127);
            const int controller = std::clamp(event.controller, 0, 127);
            const int value7 = std::clamp(static_cast<int>(std::lround(event.value * 127.0f)), 0, 127);

            juce::MidiMessage outputMessage;
            switch (event.kind)
            {
                case dsp::MidiEvent::Kind::noteOn:
                    outputMessage = juce::MidiMessage::noteOn(channel, note, static_cast<juce::uint8>(value7));
                    break;
                case dsp::MidiEvent::Kind::noteOff:
                    outputMessage = juce::MidiMessage::noteOff(channel, note);
                    break;
                case dsp::MidiEvent::Kind::allNotesOff:
                    outputMessage = juce::MidiMessage::allNotesOff(channel);
                    break;
                case dsp::MidiEvent::Kind::pitchBend:
                    outputMessage = juce::MidiMessage::pitchWheel(channel, std::clamp(static_cast<int>(8192.0f + event.value * 8191.0f), 0, 16383));
                    break;
                case dsp::MidiEvent::Kind::modWheel:
                    outputMessage = juce::MidiMessage::controllerEvent(channel, 1, value7);
                    break;
                case dsp::MidiEvent::Kind::controlChange:
                    outputMessage = juce::MidiMessage::controllerEvent(channel, controller, value7);
                    break;
            }
            if (outputMessage.getRawDataSize() == 0) continue;

            bool sentToPhysical = false;
            if (isStandaloneApp())
            {
                const juce::SpinLock::ScopedTryLockType lock(hardwareMidiOutLock_);
                if (lock.isLocked())
                {
                    for (std::size_t slot = 0; slot < kHardwareMidiOutputs; ++slot)
                    {
                        const bool routeMatches = event.portHash == 0
                            ? hardwareMidiOutputHashes_[slot] == 0
                            : hardwareMidiOutputHashes_[slot] == event.portHash;
                        if (hardwareMidiOutputs_[slot] != nullptr && routeMatches)
                        {
                            hardwareMidiOutputs_[slot]->sendMessageNow(outputMessage);
                            sentToPhysical = true;
                            break;
                        }
                    }
                }
            }
            if (!isStandaloneApp() || !sentToPhysical)
                midiMessages.addEvent(outputMessage, 0);

            if (event.sourceKey != 0)
            {
                const std::size_t w = midiOutActivityWriteIdx_.load(std::memory_order_relaxed);
                const std::size_t r = midiOutActivityReadIdx_.load(std::memory_order_acquire);
                if ((w - r) < kMidiOutActivityCap)
                {
                    midiOutActivityQueue_[w & kMidiOutActivityMask] = event.sourceKey;
                    midiOutActivityWriteIdx_.store(w + 1, std::memory_order_release);
                }
            }
        }
    }
}

bool AbdmAudioProcessor::syncGraphFromVar(const juce::var& payload)
{
    if (!payload.isObject()) return false;
    const auto* obj = payload.getDynamicObject();
    if (obj == nullptr) return false;

    const auto* nodesVar = obj->getProperty("nodes").getArray();
    if (nodesVar == nullptr) return false;

    std::vector<std::pair<std::uint32_t, spec::ModuleId>> moduleSpecs;
    moduleSpecs.reserve(static_cast<std::size_t>(nodesVar->size()));
    std::vector<std::uint32_t> bypassedKeys;
    std::unordered_map<std::string, std::uint32_t> instanceIdToKey;
    for (const auto& item : *nodesVar)
    {
        const auto* n = item.getDynamicObject();
        if (n == nullptr) continue;
        const auto key = static_cast<std::uint32_t>(static_cast<int>(n->getProperty("instanceKey")));
        const auto modEnum = static_cast<std::uint32_t>(static_cast<int>(n->getProperty("moduleIdEnum")));
        if (key != 0 && modEnum < spec::kModules.size())
        {
            moduleSpecs.emplace_back(key, static_cast<spec::ModuleId>(modEnum));
            if (n->hasProperty("bypassed") && static_cast<bool>(n->getProperty("bypassed")))
                bypassedKeys.push_back(key);
            if (n->hasProperty("instanceId"))
            {
                instanceIdToKey[n->getProperty("instanceId").toString().toStdString()] = key;
            }
        }
    }

    auto routeKey = [&instanceIdToKey](const juce::String& text, const juce::DynamicObject* value) -> std::uint32_t
    {
        if (value != nullptr && value->hasProperty("instanceKey"))
            return static_cast<std::uint32_t>(static_cast<int>(value->getProperty("instanceKey")));
        if (text.isNotEmpty() && text.containsOnly("0123456789"))
            return static_cast<std::uint32_t>(text.getLargeIntValue());
        const auto it = instanceIdToKey.find(text.toStdString());
        return it != instanceIdToKey.end() ? it->second : 0u;
    };

    auto routeChannel = [](const juce::DynamicObject* value) -> std::uint16_t
    {
        if (value == nullptr || !value->hasProperty("channel")) return 0;
        const auto channelVar = value->getProperty("channel");
        const auto text = channelVar.toString().trim().toLowerCase();
        if (text == "all" || text == "any" || text == "omni") return 0;
        return static_cast<std::uint16_t>(std::clamp(static_cast<int>(channelVar), 0, 16));
    };

    auto routePortHash = [](const juce::DynamicObject* value) -> std::uint64_t
    {
        if (value == nullptr) return 0;
        if (value->hasProperty("portHash"))
            return static_cast<std::uint64_t>(static_cast<juce::int64>(value->getProperty("portHash")));
        return dsp::hashPortId(value->getProperty("portId").toString().toStdString());
    };

    auto readBusPair = [](const juce::DynamicObject* value, std::uint8_t& chL, std::uint8_t& chR)
    {
        const juce::Array<juce::var>* pair = value != nullptr ? value->getProperty("channelPair").getArray() : nullptr;
        if (pair != nullptr && pair->size() >= 2)
        {
            chL = static_cast<std::uint8_t>(std::clamp(static_cast<int>((*pair)[0]), 0, static_cast<int>(dsp::kMaxAudioChannels) - 1));
            chR = static_cast<std::uint8_t>(std::clamp(static_cast<int>((*pair)[1]), 0, static_cast<int>(dsp::kMaxAudioChannels) - 1));
            return;
        }
        const auto* busPair = value != nullptr ? value->getProperty("busPair").getDynamicObject() : nullptr;
        const auto* source = busPair != nullptr ? busPair : value;
        if (source != nullptr && source->hasProperty("chL") && source->hasProperty("chR"))
        {
            chL = static_cast<std::uint8_t>(std::clamp(static_cast<int>(source->getProperty("chL")), 0, static_cast<int>(dsp::kMaxAudioChannels) - 1));
            chR = static_cast<std::uint8_t>(std::clamp(static_cast<int>(source->getProperty("chR")), 0, static_cast<int>(dsp::kMaxAudioChannels) - 1));
        }
    };

    std::vector<dsp::MidiRouteSpec> midiRoutes;
    std::vector<dsp::MidiRouteSpec> midiOutRoutes;
    std::vector<MidiOutputRoute> hardwareOutputs;
    std::vector<dsp::AudioBusPairSpec> audioBuses;

    auto addMidiRoute = [&](const juce::String& keyText, const juce::DynamicObject* value)
    {
        const auto key = routeKey(keyText, value);
        if (key == 0) return;
        midiRoutes.push_back(dsp::MidiRouteSpec{key, routePortHash(value), routeChannel(value)});
    };

    auto addAudioPair = [&](const juce::String& keyText, const juce::DynamicObject* value)
    {
        const auto key = routeKey(keyText, value);
        if (key == 0) return;
        std::uint8_t chL = 0;
        std::uint8_t chR = 1;
        readBusPair(value, chL, chR);
        audioBuses.push_back(dsp::AudioBusPairSpec{key, chL, chR});
    };

    if (const auto* routingObj = obj->getProperty("routing").getDynamicObject())
    {
        auto forEachBucket = [&](const char* propertyName, auto&& fn)
        {
            const auto* bucket = routingObj->getProperty(propertyName).getDynamicObject();
            if (bucket == nullptr) return;
            for (const auto& nv : bucket->getProperties())
            {
                if (const auto* value = nv.value.getDynamicObject())
                    fn(nv.name.toString(), value);
            }
        };
        forEachBucket("midiInputs", addMidiRoute);
        forEachBucket("midiOutputs", [&](const juce::String& keyText, const juce::DynamicObject* value)
        {
            const auto key = routeKey(keyText, value);
            if (key == 0) return;
            const auto hash = routePortHash(value);
            midiOutRoutes.push_back(dsp::MidiRouteSpec{key, hash, routeChannel(value)});
            if (isStandaloneApp())
            {
                const auto deviceId = value->getProperty("portId").toString();
                if (deviceId.isNotEmpty()) hardwareOutputs.push_back(MidiOutputRoute{deviceId, hash});
            }
        });
        forEachBucket("audioInputs", addAudioPair);
        forEachBucket("audioOutputs", addAudioPair);
    }

    if (const auto* midiRoutesVar = obj->getProperty("midiRoutes").getArray())
    {
        for (const auto& item : *midiRoutesVar)
            if (const auto* value = item.getDynamicObject())
                addMidiRoute(value->getProperty("instanceId").toString(), value);
    }

    if (const auto* audioBusesVar = obj->getProperty("audioBuses").getArray())
    {
        for (const auto& item : *audioBusesVar)
            if (const auto* value = item.getDynamicObject())
                addAudioPair(value->getProperty("instanceId").toString(), value);
    }

    std::vector<dsp::GraphWireSpec> wires;
    if (const auto* wiresVar = obj->getProperty("wires").getArray())
    {
        wires.reserve(static_cast<std::size_t>(wiresVar->size()));
        for (const auto& wItem : *wiresVar)
        {
            const auto* w = wItem.getDynamicObject();
            if (w == nullptr) continue;
            wires.push_back(dsp::GraphWireSpec{
                static_cast<std::uint32_t>(static_cast<int>(w->getProperty("fromKey"))),
                static_cast<std::uint16_t>(static_cast<int>(w->getProperty("fromPort"))),
                static_cast<std::uint32_t>(static_cast<int>(w->getProperty("toKey"))),
                static_cast<std::uint16_t>(static_cast<int>(w->getProperty("toPort"))),
                static_cast<bool>(w->getProperty("normalled"))});
        }
    }

    std::vector<dsp::SessionParamInit> initialParams;
    if (const auto* paramsVar = obj->getProperty("params").getArray())
    {
        initialParams.reserve(static_cast<std::size_t>(paramsVar->size()));
        for (const auto& pItem : *paramsVar)
        {
            const auto* p = pItem.getDynamicObject();
            if (p == nullptr) continue;
            const auto paramId = static_cast<std::uint32_t>(static_cast<int>(p->getProperty("paramId")));
            if (paramId == 0 || paramId > spec::kParams.size()) continue;
            initialParams.push_back(dsp::SessionParamInit{
                static_cast<std::uint32_t>(static_cast<int>(p->getProperty("instanceKey"))),
                static_cast<spec::ParamId>(paramId),
                static_cast<float>(static_cast<double>(p->getProperty("value")))});
        }
    }

    const auto audioInKey = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("audioInKey")));
    const auto audioOutKey = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("audioOutKey")));

    const juce::ScopedLock sl(stateLock_);
    if (!session_.applyGraph(moduleSpecs, wires, initialParams, audioInKey, audioOutKey, midiRoutes, audioBuses, midiOutRoutes, bypassedKeys))
    {
        return false;
    }
    setHardwareMidiOutputs(hardwareOutputs);

    if (obj->hasProperty("macros"))
    {
        macroTargets_.clearAll();
        if (const auto* macrosVar = obj->getProperty("macros").getArray())
        {
            for (const auto& mItem : *macrosVar)
            {
                const auto* m = mItem.getDynamicObject();
                if (m == nullptr) continue;
                const int idx = static_cast<int>(m->getProperty("macroIndex"));
                const auto key = static_cast<std::uint32_t>(static_cast<int>(m->getProperty("instanceKey")));
                const auto pid = static_cast<std::uint32_t>(static_cast<int>(m->getProperty("paramId")));
                const float norm = m->hasProperty("norm01") ? static_cast<float>(static_cast<double>(m->getProperty("norm01"))) : -1.0f;
                assignMacroTarget(idx, key, pid, norm);
            }
        }
    }

    serializedPatchJson_ = juce::JSON::toString(payload, true);
    return true;
}

void AbdmAudioProcessor::reclaimRetiredGraphs()
{
    const juce::ScopedLock sl(stateLock_);
    session_.reclaimRetired();
}

void AbdmAudioProcessor::readTelemetry(float& outPeakRms,
                                       float* scopeDst,
                                       int maxSamples,
                                       int& outScopeCount) const noexcept
{
    outPeakRms = session_.peakRms();
    outScopeCount = (scopeDst != nullptr && maxSamples > 0)
        ? static_cast<int>(session_.readScope(scopeDst, static_cast<std::size_t>(maxSamples)))
        : 0;
}

void AbdmAudioProcessor::setCpuMeterEnabled(bool enabled) noexcept
{
    session_.setCpuMeterEnabled(enabled);
}

bool AbdmAudioProcessor::setModuleSample(std::uint32_t instanceKey,
                                           const float* left,
                                           const float* right,
                                           std::size_t numFrames,
                                           double sampleRate)
{
    const juce::ScopedLock sl(stateLock_);
    return session_.setModuleSample(instanceKey, left, right, numFrames, sampleRate);
}

bool AbdmAudioProcessor::isCpuMeterEnabled() const noexcept
{
    return session_.isCpuMeterEnabled();
}

void AbdmAudioProcessor::readCpuTelemetry(float& outTotalPct,
                                          std::uint32_t* dstKeys,
                                          float* dstPct,
                                          int maxNodes,
                                          int& outCount) const noexcept
{
    outTotalPct = session_.totalCpuPct();
    outCount = (dstKeys != nullptr && dstPct != nullptr && maxNodes > 0)
        ? static_cast<int>(session_.readNodeCpu(dstKeys, dstPct, static_cast<std::size_t>(maxNodes)))
        : 0;
}

void AbdmAudioProcessor::setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept
{
    session_.setSignalProbeTarget(instanceKey, portIndex, input);
}

void AbdmAudioProcessor::clearTarget() noexcept
{
    session_.clearTarget();
}

bool AbdmAudioProcessor::isSignalProbeActive() const noexcept
{
    return session_.isSignalProbeActive();
}

dsp::SignalProbeSnapshot AbdmAudioProcessor::readSignalProbe() const noexcept
{
    return session_.readSignalProbe();
}

void AbdmAudioProcessor::getStateInformation(juce::MemoryBlock& destData)
{
    const juce::ScopedLock sl(stateLock_);
    auto state = apvts_.copyState();
    if (serializedPatchJson_.isNotEmpty())
    {
        state.setProperty("patchJson", serializedPatchJson_, nullptr);
    }
    std::unique_ptr<juce::XmlElement> xml(state.createXml());
    copyXmlToBinary(*xml, destData);
}

void AbdmAudioProcessor::setStateInformation(const void* data, int sizeInBytes)
{
    std::unique_ptr<juce::XmlElement> xml(getXmlFromBinary(data, sizeInBytes));
    if (xml == nullptr || !xml->hasTagName(apvts_.state.getType())) return;

    const auto tree = juce::ValueTree::fromXml(*xml);
    const juce::String patchJson = tree.getProperty("patchJson").toString();

    apvts_.replaceState(tree);
    if (patchJson.isNotEmpty())
    {
        const auto parsed = juce::JSON::parse(patchJson);
        if (parsed.isObject())
        {
            syncGraphFromVar(parsed);
        }
    }
}

juce::AudioProcessorEditor* AbdmAudioProcessor::createEditor()
{
    return new AbdmAudioProcessorEditor(*this);
}

} // namespace abd::axmod::plugin

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter()
{
    return new abd::axmod::plugin::AbdmAudioProcessor();
}
