#include "Plugin/PluginProcessor.h"
#include "Plugin/PluginEditor.h"

#include <algorithm>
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
          .withInput("Input", juce::AudioChannelSet::stereo(), true)
          .withOutput("Output", juce::AudioChannelSet::stereo(), true)),
      apvts_(*this, nullptr, "PARAMETERS", createParameterLayout())
{
    apvts_.addParameterListener("master_level", this);
    apvts_.addParameterListener("pitch_bend", this);
    apvts_.addParameterListener("mod_wheel", this);
    apvts_.addParameterListener("diagnostic_440", this);

    session_.prepare(48000.0, 512);
    session_.loadDefaultClassicMonoBass();
    session_.setMasterLevel(apvts_.getRawParameterValue("master_level")->load());
}

AbdmAudioProcessor::~AbdmAudioProcessor()
{
    apvts_.removeParameterListener("master_level", this);
    apvts_.removeParameterListener("pitch_bend", this);
    apvts_.removeParameterListener("mod_wheel", this);
    apvts_.removeParameterListener("diagnostic_440", this);
}

juce::AudioProcessorValueTreeState::ParameterLayout AbdmAudioProcessor::createParameterLayout()
{
    std::vector<std::unique_ptr<juce::RangedAudioParameter>> params;
    params.reserve(20);

    for (int i = 1; i <= 16; ++i)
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

    const auto& inSet = layouts.getMainInputChannelSet();
    return inSet == juce::AudioChannelSet::stereo() || inSet.isDisabled();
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
    const int totalOut = getTotalNumOutputChannels();
    for (int ch = 2; ch < totalOut; ++ch)
    {
        buffer.clear(ch, 0, numSamples);
    }

    if (numSamples <= 0 || totalOut < 2) return;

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
        if (msg.isNoteOn())
        {
            session_.dispatchRealtimeNoteOn(msg.getNoteNumber(), msg.getFloatVelocity());
        }
        else if (msg.isNoteOff())
        {
            session_.dispatchRealtimeNoteOff(msg.getNoteNumber());
        }
        else if (msg.isAllNotesOff() || msg.isAllSoundOff())
        {
            session_.dispatchRealtimeAllNotesOff();
        }
        else if (msg.isPitchWheel())
        {
            const float bend = (static_cast<float>(msg.getPitchWheelValue()) - 8192.0f) / 8192.0f;
            session_.dispatchRealtimePitchBend(bend);
        }
        else if (msg.isController())
        {
            const int cc = msg.getControllerNumber();
            if (cc == 1)
            {
                session_.dispatchRealtimeModWheel(static_cast<float>(msg.getControllerValue()) / 127.0f);
            }
            else if (cc == 120 || cc == 123)
            {
                session_.dispatchRealtimeAllNotesOff();
            }
        }
    }

    const bool hasStereoIn = getMainBusNumInputChannels() >= 2 && getTotalNumInputChannels() >= 2;
    const float* inL = hasStereoIn ? buffer.getReadPointer(0) : nullptr;
    const float* inR = hasStereoIn ? buffer.getReadPointer(1) : nullptr;
    float* outL = buffer.getWritePointer(0);
    float* outR = buffer.getWritePointer(1);

    session_.processBlock(inL, inR, outL, outR, static_cast<std::uint32_t>(numSamples));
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
    for (const auto& item : *nodesVar)
    {
        const auto* n = item.getDynamicObject();
        if (n == nullptr) continue;
        const auto key = static_cast<std::uint32_t>(static_cast<int>(n->getProperty("instanceKey")));
        const auto modEnum = static_cast<std::uint32_t>(static_cast<int>(n->getProperty("moduleIdEnum")));
        if (key != 0 && modEnum < spec::kModules.size())
        {
            moduleSpecs.emplace_back(key, static_cast<spec::ModuleId>(modEnum));
        }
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
    if (!session_.applyGraph(moduleSpecs, wires, initialParams, audioInKey, audioOutKey))
    {
        return false;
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
