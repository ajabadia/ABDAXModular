#pragma once

#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Core/IModuleDsp.h"
#include "Generated/ModuleSpecs.gen.h"
#include "Modules/Wave1Modules.h"
#include "Modules/Wave30UserSamplerModule.h"

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <type_traits>
#include <unordered_map>
#include <utility>
#include <vector>

namespace abd::axmod::dsp {

struct SessionParamInit
{
    std::uint32_t instanceKey{0};
    spec::ParamId param{spec::ParamId::none};
    float value{0.0f};
};
static_assert(std::is_trivially_copyable_v<SessionParamInit>, "SessionParamInit must be trivially copyable");

class ModularSession
{
public:
    ModularSession() noexcept = default;
    ~ModularSession() = default;

    ModularSession(const ModularSession&) = delete;
    ModularSession& operator=(const ModularSession&) = delete;

    // Control / non-RT lifecycle
    void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept;
    void reset() noexcept;
    void loadDefaultClassicMonoBass();

    bool applyGraph(const std::vector<std::pair<std::uint32_t, spec::ModuleId>>& moduleSpecs,
                    const std::vector<GraphWireSpec>& wires,
                    const std::vector<SessionParamInit>& initialParams,
                    std::uint32_t audioInKey,
                    std::uint32_t audioOutKey,
                    const std::vector<MidiRouteSpec>& midiRoutes = {},
                    const std::vector<AudioBusPairSpec>& audioBuses = {},
                    const std::vector<MidiRouteSpec>& midiOutRoutes = {},
                    const std::vector<std::uint32_t>& bypassedKeys = {});

    void reclaimRetired();
    bool setModuleSample(std::uint32_t instanceKey,
                         const float* left,
                         const float* right,
                         std::size_t numFrames,
                         double sampleRate);
    bool setModuleTuning(std::uint32_t instanceKey, const float* table128, std::size_t count);

    // Texto de un parametro de texto (p. ej. la formula de expr~). Solo lado de control, nunca
    // desde el callback de audio. Sin heap: buffer fijo por instancia y parametro, con truncado
    // silencioso; el modulo recibe el texto (y compila) en el setter, fuera de process().
    static constexpr std::size_t kMaxTextParamBytes = 1025; // 1024 caracteres + NUL
    static void copyTextParam(char* dst, std::size_t capacity, const char* src) noexcept;
    bool setTextParam(std::uint32_t instanceKey, spec::TextParamId param, const char* text) noexcept;
    [[nodiscard]] const char* textParam(std::uint32_t instanceKey, spec::TextParamId param) const noexcept;

    // Control / UI thread parameter & event setters (wait-free SPSC)
    bool setParam(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept;
    void setMasterLevel(float level01) noexcept;
    void setTransport(double bpm, bool playing) noexcept;
    [[nodiscard]] double transportBpm() const noexcept { return engine_.transportBpm(); }
    [[nodiscard]] bool isTransportPlaying() const noexcept { return engine_.isTransportPlaying(); }
    void setDiagnostic440(bool enabled) noexcept;

    bool enqueueNoteOn(int midiNote, float velocity01, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    bool enqueueNoteOff(int midiNote, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    bool enqueueAllNotesOff() noexcept;
    bool enqueuePitchBend(float normalizedMinus1To1, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    bool enqueueModWheel(float normalized0To1, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    bool enqueueControlChange(int controller, float value01, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;

    // RT audio thread only (strict 0 allocs, 0 locks)
    void beginAudioCallback() noexcept { inAudioCallback_.store(true, std::memory_order_seq_cst); }
    void endAudioCallback() noexcept { inAudioCallback_.store(false, std::memory_order_release); }

    void dispatchRealtimeNoteOn(int midiNote, float velocity01, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    void dispatchRealtimeNoteOff(int midiNote, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    void dispatchRealtimeAllNotesOff() noexcept;
    void dispatchRealtimePitchBend(float normalizedMinus1To1, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    void dispatchRealtimeModWheel(float normalized0To1, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;
    void dispatchRealtimeControlChange(int controller, float value01, std::uint64_t portHash = 0, std::uint16_t channel = 0) noexcept;

    void processBlock(const float* const* inputs,
                      std::uint32_t numInputs,
                      float* const* outputs,
                      std::uint32_t numOutputs,
                      std::uint32_t numFrames) noexcept;

    void processBlock(const float* inL,
                      const float* inR,
                      float* outL,
                      float* outR,
                      std::uint32_t numFrames) noexcept;

    // Consumer thread only: drena eventos de midi_out.
    std::size_t drainMidiOut(MidiEvent* dst, std::size_t maxEvents) noexcept
    {
        return engine_.drainMidiOut(dst, maxEvents);
    }
    void clearMidiOut() noexcept { engine_.clearMidiOut(); }

    // Thread-safe telemetry
    [[nodiscard]] float peakRms() const noexcept;
    std::size_t readScope(float* dst, std::size_t maxSamples) const noexcept;
    [[nodiscard]] bool readTunerTelemetry(float& freqHz, float& cents, std::int32_t& midiNote) const noexcept;
    [[nodiscard]] bool readCvMeterTelemetry(float& currentV, float& minV, float& maxV, float& peakToPeakV, std::int32_t& mode) const noexcept;
    std::size_t readDualScope(float* dstA, float* dstB, std::size_t maxSamples, int& outMode, float& outGain) const noexcept;
    std::size_t readFftSamples(float* dst, std::size_t maxSamples, float& outGain) const noexcept;
    [[nodiscard]] double sampleRate() const noexcept { return sampleRate_; }
    void setCpuMeterEnabled(bool enabled) noexcept { engine_.setCpuMeterEnabled(enabled); }
    [[nodiscard]] bool isCpuMeterEnabled() const noexcept { return engine_.isCpuMeterEnabled(); }
    void setSignalProbeTarget(std::uint32_t instanceKey, std::uint16_t portIndex, bool input) noexcept { engine_.setSignalProbeTarget(instanceKey, portIndex, input); }
    void clearTarget() noexcept { engine_.clearTarget(); }
    [[nodiscard]] bool isSignalProbeActive() const noexcept { return engine_.signalProbeActive(); }
    [[nodiscard]] SignalProbeSnapshot readSignalProbe() const noexcept { return engine_.readSignalProbe(); }
    [[nodiscard]] float totalCpuPct() const noexcept { return engine_.totalCpuPct(); }
    std::size_t readNodeCpu(std::uint32_t* dstKeys, float* dstPct, std::size_t maxCount) const noexcept
    {
        return engine_.readNodeCpu(dstKeys, dstPct, maxCount);
    }

private:
    static void countModulePorts(spec::ModuleId id, std::uint16_t& numIn, std::uint16_t& numOut) noexcept;
    static void applySpecDefaults(IModuleDsp& mod, spec::ModuleId id) noexcept;

    bool pushControlEvent(const MidiEvent& ev) noexcept;
    void drainControlEvents() noexcept;

    struct TextParamSlot
    {
        std::uint32_t instanceKey{0};
        spec::TextParamId param{spec::TextParamId::none};
        std::array<char, kMaxTextParamBytes> text{};
    };
    static constexpr std::size_t kMaxTextParamSlots = 64;

    TextParamSlot* findTextSlot(std::uint32_t instanceKey, spec::TextParamId param) noexcept;
    [[nodiscard]] const TextParamSlot* findTextSlot(std::uint32_t instanceKey, spec::TextParamId param) const noexcept;
    void applyTextParamsTo(spec::ModuleId module, std::uint32_t instanceKey, IModuleDsp& mod) noexcept;

    static constexpr std::size_t kControlQueueCap = 256;
    static constexpr std::size_t kControlQueueMask = kControlQueueCap - 1;

    GraphEngine engine_{};
    double sampleRate_{48000.0};
    double diagPhase_{0.0};

    // Control-thread owned graph registry
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> liveInstances_{};
    std::vector<std::shared_ptr<IModuleDsp>> retiredModules_{};
    std::unordered_map<std::uint32_t, std::shared_ptr<const UserSampleData>> liveSamples_{};
    std::vector<std::shared_ptr<const UserSampleData>> retiredSamples_{};
    std::unordered_map<std::uint32_t, std::array<float, 128>> liveTunings_{};
    std::array<TextParamSlot, kMaxTextParamSlots> textSlots_{};

    // Lock-free atomic state shared with RT audio & telemetry
    std::atomic<VuScopeModule*> primaryScope_{nullptr};
    std::atomic<class TunerModule*> primaryTuner_{nullptr};
    std::atomic<class CvMeterModule*> primaryCvMeter_{nullptr};
    std::atomic<class DualScopeModule*> primaryDualScope_{nullptr};
    std::atomic<class FftAnalyzerModule*> primaryFft_{nullptr};
    std::atomic<std::uint32_t> audioOutKey_{8};
    std::atomic<float> lastPeakRms_{0.0f};
    std::atomic<bool> diagnostic440_{false};
    std::atomic<bool> inAudioCallback_{false};

    std::array<MidiEvent, kControlQueueCap> controlQueue_{};
    std::atomic<std::size_t> controlWriteIdx_{0};
    std::atomic<std::size_t> controlReadIdx_{0};
};

} // namespace abd::axmod::dsp
