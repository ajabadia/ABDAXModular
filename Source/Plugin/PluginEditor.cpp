#include "Plugin/PluginEditor.h"
#include "Plugin/AbdmWebViewHelpers.h"

#include <array>

namespace abd::axmod::plugin {

AbdmAudioProcessorEditor::AbdmAudioProcessorEditor(AbdmAudioProcessor& processor)
    : AudioProcessorEditor(&processor), processor_(processor)
{
    abd::webview2::JuceWebView2Component::EventListeners listeners;
    listeners["abdmEvent"] = [this](const juce::var& msg) { handleJsEvent(msg); };

    // NativeFunction que consume el bridge (WebUI/src/bridge/BridgeNative.mjs).
    abd::webview2::JuceWebView2Component::NativeFunctions nativeFunctions;
    nativeFunctions["abdmLoadWorkingDirModules"] = [](const juce::Array<juce::var>& args,
                                                      juce::WebBrowserComponent::NativeFunctionCompletion complete) {
        complete(webview::loadWorkingDirModulesPayload(args.isEmpty() ? juce::String() : args[0].toString()));
    };
    nativeFunctions["abdmSaveWorkingDirFile"] = [](const juce::Array<juce::var>& args,
                                                 juce::WebBrowserComponent::NativeFunctionCompletion complete) {
        complete(webview::saveWorkingDirFilePayload(args.isEmpty() ? juce::String() : args[0].toString()));
    };
    // Listado y lectura de presets del directorio de trabajo (Presets/Modules y Presets/Patches).
    nativeFunctions["abdmListWorkingDirFiles"] = [](const juce::Array<juce::var>& args,
                                                   juce::WebBrowserComponent::NativeFunctionCompletion complete) {
        complete(webview::listWorkingDirFilesPayload(args.isEmpty() ? juce::String() : args[0].toString()));
    };
    nativeFunctions["abdmReadWorkingDirFile"] = [](const juce::Array<juce::var>& args,
                                                  juce::WebBrowserComponent::NativeFunctionCompletion complete) {
        complete(webview::readWorkingDirFilePayload(args.isEmpty() ? juce::String() : args[0].toString()));
    };

    webComponent_ = std::make_unique<abd::webview2::JuceWebView2Component>(
        webview::abdmResourceProvider,
        std::move(listeners),
        "moog",
        std::move(nativeFunctions),
        abd::webview2::webView2UserDataFolder("ABDAXModular"),
        webview::resolveInitialUrl());

    addAndMakeVisible(*webComponent_);

    setResizable(true, true);
    setResizeLimits(960, 600, 4096, 2160);
    setSize(1280, 760);
    webComponent_->setBounds(getLocalBounds());

    startTimerHz(30);
}

void AbdmAudioProcessorEditor::parentHierarchyChanged()
{
    if (!processor_.isStandaloneApp())
        return;

    juce::Component::SafePointer<AbdmAudioProcessorEditor> safeThis(this);
    juce::MessageManager::callAsync([safeThis]() {
        if (safeThis == nullptr)
            return;
        if (auto* docWin = dynamic_cast<juce::DocumentWindow*>(safeThis->getTopLevelComponent()))
            docWin->setTitleBarButtonsRequired(juce::DocumentWindow::allButtons, false);
    });
}

AbdmAudioProcessorEditor::~AbdmAudioProcessorEditor()
{
    stopTimer();
    webComponent_.reset();
}

void AbdmAudioProcessorEditor::paint(juce::Graphics& g)
{
    g.fillAll(juce::Colour(0xff101114));
}

void AbdmAudioProcessorEditor::resized()
{
    if (webComponent_ != nullptr)
    {
        webComponent_->setBounds(getLocalBounds());
    }
}

void AbdmAudioProcessorEditor::emitHostInfo()
{
    if (webComponent_ == nullptr) return;
    juce::DynamicObject::Ptr obj = new juce::DynamicObject();
    obj->setProperty("type", "hostInfo");
    obj->setProperty("mode", "native");
    obj->setProperty("standalone", processor_.isStandaloneApp());
    obj->setProperty("sampleRate", processor_.getSampleRate() > 0.0 ? processor_.getSampleRate() : 48000.0);
    obj->setProperty("apvtsMacros", 20);

    juce::Array<juce::var> midiInputs;
    juce::Array<juce::var> midiOutputs;
    if (processor_.isStandaloneApp())
    {
        const auto activeIn = processor_.activeMidiInputId();
        for (const auto& d : juce::MidiInput::getAvailableDevices())
        {
            juce::DynamicObject::Ptr item = new juce::DynamicObject();
            item->setProperty("id", d.identifier);
            item->setProperty("name", d.name);
            item->setProperty("enabled", d.identifier == activeIn);
            midiInputs.add(juce::var(item.get()));
        }
        for (const auto& d : juce::MidiOutput::getAvailableDevices())
        {
            juce::DynamicObject::Ptr item = new juce::DynamicObject();
            item->setProperty("id", d.identifier);
            item->setProperty("name", d.name);
            item->setProperty("enabled", false);
            midiOutputs.add(juce::var(item.get()));
        }
    }
    obj->setProperty("midiInputs", midiInputs);
    obj->setProperty("midiOutputs", midiOutputs);
    webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(obj.get()));
}

void AbdmAudioProcessorEditor::emitSystemSettings()
{
    if (webComponent_ == nullptr) return;
    const auto& s = processor_.systemSettings();
    juce::DynamicObject::Ptr obj = new juce::DynamicObject();
    obj->setProperty("type", "systemSettings");
    obj->setProperty("workingDirectory", juce::String(s.workingDirectory));
    obj->setProperty("locale", juce::String(s.locale));
    obj->setProperty("colorScheme", juce::String(s.colorScheme));
    webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(obj.get()));
}

void AbdmAudioProcessorEditor::timerCallback()
{
    processor_.reclaimRetiredGraphs();

    if (!isUiReady_ || webComponent_ == nullptr) return;

    std::array<float, 128> scopeBuf{};
    float rms = 0.0f;
    int scopeCount = 0;
    processor_.readTelemetry(rms, scopeBuf.data(), static_cast<int>(scopeBuf.size()), scopeCount);

    juce::Array<juce::var> scopeArray;
    if (scopeCount > 0)
    {
        scopeArray.ensureStorageAllocated(scopeCount);
        for (int i = 0; i < scopeCount; ++i)
        {
            scopeArray.add(scopeBuf[static_cast<std::size_t>(i)]);
        }
    }

    juce::DynamicObject::Ptr obj = new juce::DynamicObject();
    obj->setProperty("type", "telemetry");
    obj->setProperty("rms", rms);
    obj->setProperty("scope", scopeArray);
    if (processor_.isCpuMeterEnabled())
    {
        std::array<std::uint32_t, 256> cpuKeys{};
        std::array<float, 256> cpuPcts{};
        float cpuTotal = 0.0f;
        int cpuCount = 0;
        processor_.readCpuTelemetry(cpuTotal, cpuKeys.data(), cpuPcts.data(), static_cast<int>(cpuKeys.size()), cpuCount);
        juce::Array<juce::var> cpuNodes;
        cpuNodes.ensureStorageAllocated(cpuCount);
        for (int i = 0; i < cpuCount; ++i)
        {
            juce::DynamicObject::Ptr item = new juce::DynamicObject();
            item->setProperty("key", static_cast<int>(cpuKeys[static_cast<std::size_t>(i)]));
            item->setProperty("pct", cpuPcts[static_cast<std::size_t>(i)]);
            cpuNodes.add(juce::var(item.get()));
        }
        obj->setProperty("cpuTotal", cpuTotal);
        obj->setProperty("cpuNodes", cpuNodes);
    }
    if (processor_.isSignalProbeActive())
    {
        const auto probe = processor_.readSignalProbe();
        juce::DynamicObject::Ptr signal = new juce::DynamicObject();
        signal->setProperty("value", probe.value);
        signal->setProperty("peak", probe.peak);
        signal->setProperty("activeChannels", static_cast<int>(probe.activeChannels));
        signal->setProperty("valid", probe.valid);
        obj->setProperty("signalProbe", juce::var(signal.get()));
    }
    webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(obj.get()));

    std::array<AbdmAudioProcessor::MidiCcEvent, 32> midiCcEvents{};
    const auto midiCcCount = processor_.drainHardwareMidiCc(midiCcEvents.data(), midiCcEvents.size());
    for (std::size_t i = 0; i < midiCcCount; ++i)
    {
        const auto& ev = midiCcEvents[i];
        juce::DynamicObject::Ptr ccObj = new juce::DynamicObject();
        ccObj->setProperty("type", "midiCc");
        // WebUI usa canales MIDI 0..15; el motor C++ usa 0=omni / 1..16.
        ccObj->setProperty("channel", static_cast<int>(ev.channel > 0 ? ev.channel - 1 : 0));
        ccObj->setProperty("cc", static_cast<int>(ev.controller));
        ccObj->setProperty("value01", ev.value01);
        ccObj->setProperty("portId", juce::String(ev.portId.data()));
        ccObj->setProperty("portName", juce::String(ev.portName.data()));
        webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(ccObj.get()));
    }

    std::vector<AbdmAudioProcessor::MacroUiUpdate> macroUpdates;
    processor_.drainMacroUiUpdates(macroUpdates);
    if (!macroUpdates.empty())
    {
        juce::Array<juce::var> list;
        for (const auto& u : macroUpdates)
        {
            juce::DynamicObject::Ptr item = new juce::DynamicObject();
            item->setProperty("macroIndex", u.macroIndex);
            item->setProperty("instanceKey", static_cast<int>(u.instanceKey));
            item->setProperty("paramId", static_cast<int>(u.paramId));
            item->setProperty("value", u.value);
            item->setProperty("norm01", u.norm01);
            list.add(juce::var(item.get()));
        }
        juce::DynamicObject::Ptr mObj = new juce::DynamicObject();
        mObj->setProperty("type", "macroValues");
        mObj->setProperty("updates", list);
        webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(mObj.get()));
    }

    std::array<std::uint32_t, 64> midiOutKeys{};
    const auto midiOutCount = processor_.drainMidiOutActivity(midiOutKeys.data(), midiOutKeys.size());
    if (midiOutCount > 0)
    {
        juce::Array<juce::var> keys;
        for (std::size_t i = 0; i < midiOutCount; ++i)
        {
            bool duplicate = false;
            for (int j = 0; j < keys.size(); ++j)
                duplicate = duplicate || static_cast<std::uint32_t>(static_cast<int>(keys[j])) == midiOutKeys[i];
            if (!duplicate) keys.add(static_cast<int>(midiOutKeys[i]));
        }
        juce::DynamicObject::Ptr activity = new juce::DynamicObject();
        activity->setProperty("type", "midiOutActivity");
        activity->setProperty("sourceKeys", keys);
        webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(activity.get()));
    }
}

void AbdmAudioProcessorEditor::handleJsEvent(const juce::var& msg)
{
    if (!msg.isObject()) return;
    const auto* obj = msg.getDynamicObject();
    if (obj == nullptr) return;

    const auto type = obj->getProperty("type").toString();

    if (type == "uiReady")
    {
        isUiReady_ = true;
        emitHostInfo();
        emitSystemSettings();
        return;
    }

    if (type == "noteOn")
    {
        const int note = static_cast<int>(obj->getProperty("note"));
        const float vel = static_cast<float>(static_cast<double>(obj->getProperty("velocity")));
        processor_.enqueueUiNoteOn(note, vel > 1.0f ? (vel / 127.0f) : vel);
        return;
    }

    if (type == "noteOff")
    {
        processor_.enqueueUiNoteOff(static_cast<int>(obj->getProperty("note")));
        return;
    }

    if (type == "allNotesOff")
    {
        processor_.enqueueUiAllNotesOff();
        return;
    }

    if (type == "pitchBend")
    {
        processor_.enqueueUiPitchBend(static_cast<float>(static_cast<double>(obj->getProperty("value"))));
        return;
    }

    if (type == "modWheel")
    {
        processor_.enqueueUiModWheel(static_cast<float>(static_cast<double>(obj->getProperty("value"))));
        return;
    }

    if (type == "setParam")
    {
        const auto key = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("instanceKey")));
        const auto paramId = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("paramId")));
        const float value = static_cast<float>(static_cast<double>(obj->getProperty("value")));
        processor_.setModuleParam(key, paramId, value);
        return;
    }

    if (type == "syncGraph")
    {
        processor_.syncGraphFromVar(msg);
        return;
    }

    if (type == "setTransport")
    {
        const double bpm = static_cast<double>(obj->getProperty("bpm"));
        const bool playing = static_cast<bool>(obj->getProperty("playing"));
        processor_.setTransport(bpm > 0.0 ? bpm : 120.0, playing);
        return;
    }

    if (type == "setDiagnostic440")
    {
        processor_.setDiagnostic440(static_cast<bool>(obj->getProperty("enabled")));
        return;
    }

    if (type == "setCpuMeter")
    {
        processor_.setCpuMeterEnabled(static_cast<bool>(obj->getProperty("enabled")));
        return;
    }

    if (type == "setSignalProbeTarget")
    {
        const auto key = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("instanceKey")));
        const int rawPort = static_cast<int>(obj->getProperty("portIndex"));
        const auto port = static_cast<std::uint16_t>(rawPort > 0 ? rawPort : 0);
        const bool input = obj->getProperty("direction").toString() != "out";
        processor_.setSignalProbeTarget(key, port, input);
        return;
    }

    if (type == "clearTarget")
    {
        processor_.clearTarget();
        return;
    }

    if (type == "setModuleSample")
    {
        const auto key = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("instanceKey")));
        const double sr = static_cast<double>(obj->getProperty("sampleRate"));
        juce::MemoryBlock leftBlk;
        juce::MemoryBlock rightBlk;
        if (leftBlk.fromBase64Encoding(obj->getProperty("leftB64").toString()) && leftBlk.getSize() >= sizeof(float))
        {
            const std::size_t frames = leftBlk.getSize() / sizeof(float);
            const float* leftPtr = static_cast<const float*>(leftBlk.getData());
            const float* rightPtr = (rightBlk.fromBase64Encoding(obj->getProperty("rightB64").toString()) && rightBlk.getSize() == leftBlk.getSize())
                ? static_cast<const float*>(rightBlk.getData())
                : nullptr;
            processor_.setModuleSample(key, leftPtr, rightPtr, frames, sr > 1000.0 ? sr : 48000.0);
        }
        return;
    }

    if (type == "assignMacro")
    {
        const int idx = static_cast<int>(obj->getProperty("macroIndex"));
        const auto key = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("instanceKey")));
        const auto pid = static_cast<std::uint32_t>(static_cast<int>(obj->getProperty("paramId")));
        const float norm = obj->hasProperty("norm01") ? static_cast<float>(static_cast<double>(obj->getProperty("norm01"))) : -1.0f;
        processor_.assignMacroTarget(idx, key, pid, norm);
        return;
    }

    if (type == "setMacroValue")
    {
        processor_.setMacroValueFromUi(
            static_cast<int>(obj->getProperty("macroIndex")),
            static_cast<float>(static_cast<double>(obj->getProperty("norm01"))));
        return;
    }

    if (type == "updateSystemSettings")
    {
        auto next = processor_.systemSettings();
        if (obj->hasProperty("workingDirectory")) next.workingDirectory = obj->getProperty("workingDirectory").toString().trim().toStdString();
        if (obj->hasProperty("locale")) next.locale = obj->getProperty("locale").toString().toStdString();
        if (obj->hasProperty("colorScheme")) next.colorScheme = obj->getProperty("colorScheme").toString().toStdString();
        processor_.updateSystemSettings(next);
        emitSystemSettings();
        return;
    }

    if (type == "refreshMidiDevices")
    {
        emitHostInfo();
        return;
    }

    if (type == "selectMidiInput")
    {
        processor_.setHardwareMidiInput(obj->getProperty("deviceId").toString());
        emitHostInfo();
        return;
    }

    if (type == "chooseWorkingDir")
    {
        const juce::File initial(processor_.systemSettings().workingDirectory);
        folderChooser_ = std::make_unique<juce::FileChooser>(
            "Select ABDAXModular Working Directory",
            initial.isDirectory() ? initial : juce::File::getSpecialLocation(juce::File::userDocumentsDirectory));
        juce::Component::SafePointer<AbdmAudioProcessorEditor> safeThis(this);
        folderChooser_->launchAsync(
            juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectDirectories,
            [safeThis](const juce::FileChooser& chooser) {
                if (safeThis == nullptr) return;
                const auto chosen = chooser.getResult();
                if (chosen.isDirectory())
                {
                    auto next = safeThis->processor_.systemSettings();
                    next.workingDirectory = chosen.getFullPathName().toStdString();
                    safeThis->processor_.updateSystemSettings(next);
                    safeThis->emitSystemSettings();
                }
            });
    }
}

} // namespace abd::axmod::plugin
