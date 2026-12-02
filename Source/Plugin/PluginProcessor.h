#pragma once

#include "Core/ModularSession.h"
#include "Generated/ModuleSpecs.gen.h"

#include <juce_audio_processors/juce_audio_processors.h>

#include <cstdint>

namespace abd::axmod::plugin {

class AbdmAudioProcessor final : public juce::AudioProcessor,
                                 public juce::AudioProcessorValueTreeState::Listener
{
public:
    AbdmAudioProcessor();
    ~AbdmAudioProcessor() override;

    void prepareToPlay(double sampleRate, int samplesPerBlock) override;
    void releaseResources() override;
    bool isBusesLayoutSupported(const BusesLayout& layouts) const override;

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midiMessages) override;

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }

    const juce::String getName() const override { return "ABDAXModular"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return true; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 1.0; }

    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return "Classic Mono Bass"; }
    void changeProgramName(int, const juce::String&) override {}

    void getStateInformation(juce::MemoryBlock& destData) override;
    void setStateInformation(const void* data, int sizeInBytes) override;

    void parameterChanged(const juce::String& parameterID, float newValue) override;

    bool enqueueUiNoteOn(int midiNote, float velocity01) noexcept;
    bool enqueueUiNoteOff(int midiNote) noexcept;
    bool enqueueUiAllNotesOff() noexcept;

    bool setModuleParam(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept;
    void setTransport(double bpm, bool playing) noexcept;
    void setDiagnostic440(bool enabled) noexcept;
    bool syncGraphFromVar(const juce::var& payload);
    void reclaimRetiredGraphs();

    void readTelemetry(float& outPeakRms, float* scopeDst, int maxSamples, int& outScopeCount) const noexcept;
    [[nodiscard]] bool isStandaloneApp() const noexcept { return wrapperType == wrapperType_Standalone; }
    [[nodiscard]] juce::AudioProcessorValueTreeState& apvts() noexcept { return apvts_; }

private:
    static juce::AudioProcessorValueTreeState::ParameterLayout createParameterLayout();

    juce::AudioProcessorValueTreeState apvts_;
    dsp::ModularSession session_{};

    juce::CriticalSection stateLock_{};
    juce::String serializedPatchJson_{};

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AbdmAudioProcessor)
};

} // namespace abd::axmod::plugin
