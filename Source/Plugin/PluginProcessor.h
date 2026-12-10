#pragma once

#include "Core/AbdmMacroMapping.h"
#include "Core/AbdmSystemSettings.h"
#include "Core/ModularSession.h"
#include "Generated/ModuleSpecs.gen.h"

#include <juce_audio_devices/juce_audio_devices.h>
#include <juce_audio_processors/juce_audio_processors.h>

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <vector>

namespace abd::axmod::plugin {

class AbdmAudioProcessor final : public juce::AudioProcessor,
                                 public juce::AudioProcessorValueTreeState::Listener,
                                 private juce::MidiInputCallback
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
    bool enqueueUiPitchBend(float normalizedMinus1To1) noexcept;
    bool enqueueUiModWheel(float normalized0To1) noexcept;

    bool setModuleParam(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept;
    bool setModuleSample(std::uint32_t instanceKey, const float* left, const float* right, std::size_t numFrames, double sampleRate);
    void setTransport(double bpm, bool playing) noexcept;
    void setDiagnostic440(bool enabled) noexcept;
    bool syncGraphFromVar(const juce::var& payload);
    void reclaimRetiredGraphs();

    void readTelemetry(float& outPeakRms, float* scopeDst, int maxSamples, int& outScopeCount) const noexcept;
    void setCpuMeterEnabled(bool enabled) noexcept;
    [[nodiscard]] bool isCpuMeterEnabled() const noexcept;
    void readCpuTelemetry(float& outTotalPct, std::uint32_t* dstKeys, float* dstPct, int maxNodes, int& outCount) const noexcept;
    void setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept;
    void clearTarget() noexcept;
    [[nodiscard]] bool isSignalProbeActive() const noexcept;
    [[nodiscard]] dsp::SignalProbeSnapshot readSignalProbe() const noexcept;
    [[nodiscard]] bool isStandaloneApp() const noexcept { return wrapperType == wrapperType_Standalone; }
    void setHardwareMidiInput(const juce::String& deviceId);
    [[nodiscard]] const juce::String& activeMidiInputId() const noexcept { return activeMidiInputId_; }
    [[nodiscard]] juce::AudioProcessorValueTreeState& apvts() noexcept { return apvts_; }
    [[nodiscard]] const core::AbdmSystemSettings& systemSettings() const noexcept { return systemSettings_; }
    void updateSystemSettings(const core::AbdmSystemSettings& next);

    struct MacroUiUpdate
    {
        int macroIndex{0};
        std::uint32_t instanceKey{0};
        std::uint32_t paramId{0};
        float value{0.0f};
        float norm01{0.0f};
    };

    void assignMacroTarget(int oneBasedIndex, std::uint32_t instanceKey, std::uint32_t paramIdEnum, float initialNorm01 = -1.0f);
    void setMacroValueFromUi(int oneBasedIndex, float norm01);
    void drainMacroUiUpdates(std::vector<MacroUiUpdate>& out);

    struct MidiCcEvent
    {
        std::uint16_t channel{0};
        std::uint8_t controller{0};
        float value01{0.0f};
        std::uint64_t portHash{0};
        std::array<char, 96> portId{};
        std::array<char, 96> portName{};
    };

    std::size_t drainHardwareMidiCc(MidiCcEvent* dst, std::size_t maxEvents) noexcept;
    std::size_t drainMidiOutActivity(std::uint32_t* dst, std::size_t maxEvents) noexcept;

private:
    struct MidiOutputRoute
    {
        juce::String deviceId;
        std::uint64_t portHash{0};
    };
    void setHardwareMidiOutputs(const std::vector<MidiOutputRoute>& routes);

    static juce::AudioProcessorValueTreeState::ParameterLayout createParameterLayout();
    void handleIncomingMidiMessage(juce::MidiInput* source, const juce::MidiMessage& message) override;
    void pushHardwareMidiCc(std::uint16_t channel,
                            int controller,
                            float value01,
                            std::uint64_t portHash,
                            const juce::String& portId,
                            const juce::String& portName) noexcept;

    juce::AudioProcessorValueTreeState apvts_;
    dsp::ModularSession session_{};
    core::AbdmSystemSettings systemSettings_{};
    core::MacroTargetTable macroTargets_{};
    bool updatingMacroFromUi_{false};
    std::unique_ptr<juce::MidiInput> hardwareMidiInput_{};
    juce::String activeMidiInputId_{};

    juce::CriticalSection stateLock_{};
    juce::String serializedPatchJson_{};

    static constexpr std::size_t kMidiCcQueueCap = 128;
    static constexpr std::size_t kMidiCcQueueMask = kMidiCcQueueCap - 1;
    std::array<MidiCcEvent, kMidiCcQueueCap> midiCcQueue_{};
    std::atomic<std::size_t> midiCcWriteIdx_{0};
    std::atomic<std::size_t> midiCcReadIdx_{0};

    static constexpr std::size_t kMidiOutActivityCap = 256;
    static constexpr std::size_t kMidiOutActivityMask = kMidiOutActivityCap - 1;
    std::array<std::uint32_t, kMidiOutActivityCap> midiOutActivityQueue_{};
    std::atomic<std::size_t> midiOutActivityWriteIdx_{0};
    std::atomic<std::size_t> midiOutActivityReadIdx_{0};

    static constexpr std::size_t kHardwareMidiOutputs = 4;
    std::array<std::unique_ptr<juce::MidiOutput>, kHardwareMidiOutputs> hardwareMidiOutputs_{};
    std::array<juce::String, kHardwareMidiOutputs> hardwareMidiOutputIds_{};
    std::array<std::uint64_t, kHardwareMidiOutputs> hardwareMidiOutputHashes_{};
    juce::SpinLock hardwareMidiOutLock_;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(AbdmAudioProcessor)
};

} // namespace abd::axmod::plugin
