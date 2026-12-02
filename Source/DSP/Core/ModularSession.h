#pragma once

#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Core/IModuleDsp.h"
#include "Generated/ModuleSpecs.gen.h"
#include "Modules/Wave1Modules.h"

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

struct SessionControlEvent
{
    enum class Kind : std::uint8_t
    {
        noteOn = 1,
        noteOff = 2,
        allNotesOff = 3,
        pitchBend = 4,
        modWheel = 5,
    };

    Kind kind{Kind::allNotesOff};
    int note{60};
    float value{0.0f};
};
static_assert(std::is_trivially_copyable_v<SessionControlEvent>, "SessionControlEvent must be trivially copyable");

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
                    std::uint32_t audioOutKey);

    void reclaimRetired();

    // Control / UI thread parameter & event setters (wait-free SPSC)
    bool setParam(std::uint32_t instanceKey, spec::ParamId param, float value) noexcept;
    void setMasterLevel(float level01) noexcept;
    void setTransport(double bpm, bool playing) noexcept;
    void setDiagnostic440(bool enabled) noexcept;

    bool enqueueNoteOn(int midiNote, float velocity01) noexcept;
    bool enqueueNoteOff(int midiNote) noexcept;
    bool enqueueAllNotesOff() noexcept;
    bool enqueuePitchBend(float normalizedMinus1To1) noexcept;
    bool enqueueModWheel(float normalized0To1) noexcept;

    // RT audio thread only (strict 0 allocs, 0 locks)
    void beginAudioCallback() noexcept { inAudioCallback_.store(true, std::memory_order_seq_cst); }
    void endAudioCallback() noexcept { inAudioCallback_.store(false, std::memory_order_release); }

    void dispatchRealtimeNoteOn(int midiNote, float velocity01) noexcept;
    void dispatchRealtimeNoteOff(int midiNote) noexcept;
    void dispatchRealtimeAllNotesOff() noexcept;
    void dispatchRealtimePitchBend(float normalizedMinus1To1) noexcept;
    void dispatchRealtimeModWheel(float normalized0To1) noexcept;

    void processBlock(const float* inL,
                      const float* inR,
                      float* outL,
                      float* outR,
                      std::uint32_t numFrames) noexcept;

    // Thread-safe telemetry
    [[nodiscard]] float peakRms() const noexcept;
    std::size_t readScope(float* dst, std::size_t maxSamples) const noexcept;
    [[nodiscard]] double sampleRate() const noexcept { return sampleRate_; }

private:
    static void countModulePorts(spec::ModuleId id, std::uint16_t& numIn, std::uint16_t& numOut) noexcept;
    static void applySpecDefaults(IModuleDsp& mod, spec::ModuleId id) noexcept;

    bool pushControlEvent(const SessionControlEvent& ev) noexcept;
    void drainControlEvents(MidiCvModule* midi) noexcept;

    static constexpr std::size_t kControlQueueCap = 256;
    static constexpr std::size_t kControlQueueMask = kControlQueueCap - 1;

    GraphEngine engine_{};
    double sampleRate_{48000.0};
    double diagPhase_{0.0};

    // Control-thread owned graph registry
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> liveInstances_{};
    std::vector<std::shared_ptr<IModuleDsp>> retiredModules_{};

    // Lock-free atomic state shared with RT audio & telemetry
    std::atomic<MidiCvModule*> primaryMidi_{nullptr};
    std::atomic<VuScopeModule*> primaryScope_{nullptr};
    std::atomic<std::uint32_t> audioOutKey_{8};
    std::atomic<float> lastPeakRms_{0.0f};
    std::atomic<bool> diagnostic440_{false};
    std::atomic<bool> inAudioCallback_{false};

    std::array<SessionControlEvent, kControlQueueCap> controlQueue_{};
    std::atomic<std::size_t> controlWriteIdx_{0};
    std::atomic<std::size_t> controlReadIdx_{0};
};

} // namespace abd::axmod::dsp
