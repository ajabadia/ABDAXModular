#pragma once

#include "Plugin/PluginProcessor.h"

#include <WebView2Bridge/JuceWebView2Component.h>
#include <juce_audio_processors/juce_audio_processors.h>
#include <juce_gui_extra/juce_gui_extra.h>

#include <memory>

namespace abd::axmod::plugin {

class AbdmAudioProcessorEditor final : public juce::AudioProcessorEditor,
                                       private juce::Timer
{
public:
    explicit AbdmAudioProcessorEditor(AbdmAudioProcessor& processor);
    ~AbdmAudioProcessorEditor() override;

    void paint(juce::Graphics& g) override;
    void resized() override;
    void parentHierarchyChanged() override;

private:
    void timerCallback() override;
    void handleJsEvent(const juce::var& msg);
    void emitHostInfo();
    void emitSystemSettings();

    AbdmAudioProcessor& processor_;
    std::unique_ptr<abd::webview2::JuceWebView2Component> webComponent_;
    std::unique_ptr<juce::FileChooser> folderChooser_;
    bool isUiReady_{false};

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AbdmAudioProcessorEditor)
};

} // namespace abd::axmod::plugin
