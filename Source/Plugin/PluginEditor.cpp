#include "Plugin/PluginEditor.h"
#include "Plugin/AbdmWebViewHelpers.h"

#include <array>

namespace abd::axmod::plugin {

AbdmAudioProcessorEditor::AbdmAudioProcessorEditor(AbdmAudioProcessor& processor)
    : AudioProcessorEditor(&processor), processor_(processor)
{
    abd::webview2::JuceWebView2Component::EventListeners listeners;
    listeners["abdmEvent"] = [this](const juce::var& msg) { handleJsEvent(msg); };

    webComponent_ = std::make_unique<abd::webview2::JuceWebView2Component>(
        webview::abdmResourceProvider,
        std::move(listeners),
        "moog",
        abd::webview2::JuceWebView2Component::NativeFunctions{},
        abd::webview2::webView2UserDataFolder("ABDAXModular"),
        webview::resolveInitialUrl());

    addAndMakeVisible(*webComponent_);

    setResizable(true, true);
    setResizeLimits(960, 600, 2560, 1440);
    setSize(1280, 760);
    webComponent_->setBounds(getLocalBounds());

    startTimerHz(30);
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
    obj->setProperty("apvtsMacros", 16);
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
    webComponent_->emitEventIfBrowserIsVisible("onNativeTelemetry", juce::var(obj.get()));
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
    }
}

} // namespace abd::axmod::plugin
