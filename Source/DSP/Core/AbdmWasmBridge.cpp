#include "Core/AbdmWasmBridge.h"
#include "Core/ModularSession.h"
#include "Generated/ModuleSpecs.gen.h"

#include <algorithm>
#include <array>
#include <cstring>
#include <string_view>
#include <type_traits>
#include <utility>
#include <vector>

namespace {

using namespace abd::axmod;
using namespace abd::axmod::dsp;

struct BridgeState
{
    ModularSession session{};
    std::vector<std::pair<std::uint32_t, spec::ModuleId>> pendingModules{};
    std::vector<GraphWireSpec> pendingWires{};
    std::vector<MidiRouteSpec> pendingMidiRoutes{};
    std::vector<MidiRouteSpec> pendingMidiOutRoutes{};
    std::vector<AudioBusPairSpec> pendingAudioBuses{};
    std::vector<std::uint32_t> pendingBypassedKeys{};
};

BridgeState& state() noexcept
{
    static BridgeState s;
    return s;
}

} // namespace

extern "C" {

void abdm_init_engine(double sampleRate) noexcept
{
    auto& st = state();
    st.pendingModules.clear();
    st.pendingWires.clear();
    st.pendingMidiRoutes.clear();
    st.pendingMidiOutRoutes.clear();
    st.pendingAudioBuses.clear();
    st.pendingBypassedKeys.clear();
    st.session.prepare(sampleRate, 512);
    st.session.loadDefaultClassicMonoBass();
}

void abdm_reset_graph_builder() noexcept
{
    auto& st = state();
    st.pendingModules.clear();
    st.pendingWires.clear();
    st.pendingMidiRoutes.clear();
    st.pendingMidiOutRoutes.clear();
    st.pendingAudioBuses.clear();
    st.pendingBypassedKeys.clear();
}

int abdm_builder_add_module(std::uint32_t instanceKey, std::uint32_t moduleIdEnum) noexcept
{
    if (instanceKey == 0 || moduleIdEnum >= spec::kModules.size()) return 0;
    state().pendingModules.emplace_back(instanceKey, static_cast<spec::ModuleId>(moduleIdEnum));
    return 1;
}

int abdm_builder_set_bypassed(std::uint32_t instanceKey, int bypassed) noexcept
{
    if (instanceKey == 0) return 0;
    auto& keys = state().pendingBypassedKeys;
    if (bypassed != 0)
    {
        if (std::find(keys.begin(), keys.end(), instanceKey) == keys.end())
            keys.push_back(instanceKey);
    }
    else
    {
        keys.erase(std::remove(keys.begin(), keys.end(), instanceKey), keys.end());
    }
    return 1;
}

int abdm_builder_add_wire(std::uint32_t fromKey,
                          std::uint16_t fromPort,
                          std::uint32_t toKey,
                          std::uint16_t toPort,
                          int normalled) noexcept
{
    state().pendingWires.push_back(GraphWireSpec{fromKey, fromPort, toKey, toPort, normalled != 0});
    return 1;
}

int abdm_builder_set_midi_route(std::uint32_t instanceKey, std::uint64_t portHash, std::uint32_t channel) noexcept
{
    if (instanceKey == 0 || channel > 16) return 0;
    state().pendingMidiRoutes.push_back(MidiRouteSpec{instanceKey, portHash, static_cast<std::uint16_t>(channel)});
    return 1;
}

int abdm_builder_set_midi_route_id(std::uint32_t instanceKey, const char* portId, std::uint32_t channel) noexcept
{
    if (portId == nullptr) return 0;
    return abdm_builder_set_midi_route(instanceKey, hashPortId(std::string_view(portId, std::strlen(portId))), channel);
}

int abdm_builder_set_midi_out_route(std::uint32_t instanceKey, std::uint64_t portHash, std::uint32_t channel) noexcept
{
    if (instanceKey == 0 || channel > 16) return 0;
    state().pendingMidiOutRoutes.push_back(MidiRouteSpec{instanceKey, portHash, static_cast<std::uint16_t>(channel)});
    return 1;
}

int abdm_builder_set_midi_out_route_id(std::uint32_t instanceKey, const char* portId, std::uint32_t channel) noexcept
{
    if (portId == nullptr) return 0;
    return abdm_builder_set_midi_out_route(instanceKey, hashPortId(std::string_view(portId, std::strlen(portId))), channel);
}

int abdm_builder_set_audio_bus_pair(std::uint32_t instanceKey, std::uint32_t chL, std::uint32_t chR) noexcept
{
    if (instanceKey == 0 || chL >= kMaxAudioChannels || chR >= kMaxAudioChannels) return 0;
    state().pendingAudioBuses.push_back(AudioBusPairSpec{
        instanceKey, static_cast<std::uint8_t>(chL), static_cast<std::uint8_t>(chR)});
    return 1;
}

int abdm_builder_commit(std::uint32_t audioInKey, std::uint32_t audioOutKey) noexcept
{
    auto& st = state();
    const bool ok = st.session.applyGraph(st.pendingModules,
                                          st.pendingWires,
                                          {},
                                          audioInKey,
                                          audioOutKey,
                                          st.pendingMidiRoutes,
                                          st.pendingAudioBuses,
                                          st.pendingMidiOutRoutes,
                                          st.pendingBypassedKeys);
    st.session.reclaimRetired();
    return ok ? 1 : 0;
}

void abdm_note_on(int midiNote, float velocity01) noexcept
{
    state().session.enqueueNoteOn(midiNote, velocity01);
}

void abdm_note_off(int midiNote) noexcept
{
    state().session.enqueueNoteOff(midiNote);
}

void abdm_all_notes_off() noexcept
{
    state().session.enqueueAllNotesOff();
}

void abdm_note_on_routed(int midiNote, float velocity01, std::uint64_t portHash, int channel) noexcept
{
    const auto ch = static_cast<std::uint16_t>(std::clamp(channel, 0, 16));
    state().session.enqueueNoteOn(midiNote, velocity01, portHash, ch);
}

void abdm_note_off_routed(int midiNote, std::uint64_t portHash, int channel) noexcept
{
    const auto ch = static_cast<std::uint16_t>(std::clamp(channel, 0, 16));
    state().session.enqueueNoteOff(midiNote, portHash, ch);
}

void abdm_pitch_bend_routed(float normalizedMinus1To1, std::uint64_t portHash, int channel) noexcept
{
    const auto ch = static_cast<std::uint16_t>(std::clamp(channel, 0, 16));
    state().session.enqueuePitchBend(normalizedMinus1To1, portHash, ch);
}

void abdm_mod_wheel_routed(float normalized0To1, std::uint64_t portHash, int channel) noexcept
{
    const auto ch = static_cast<std::uint16_t>(std::clamp(channel, 0, 16));
    state().session.enqueueModWheel(normalized0To1, portHash, ch);
}

void abdm_midi_cc(int channel, int controller, float value01, std::uint64_t portHash) noexcept
{
    const auto ch = static_cast<std::uint16_t>(std::clamp(channel, 0, 16));
    state().session.enqueueControlChange(controller, value01, portHash, ch);
}

int abdm_set_param(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept
{
    if (paramIdEnum == 0 || paramIdEnum > spec::kParams.size()) return 0;
    return state().session.setParam(instanceKey, static_cast<spec::ParamId>(paramIdEnum), value) ? 1 : 0;
}

int abdm_set_text_param(std::uint32_t instanceKey, std::uint32_t textParamIdEnum, const char* text) noexcept
{
    if (textParamIdEnum == 0 || textParamIdEnum > spec::kTextParams.size() || text == nullptr) return 0;
    return state().session.setTextParam(instanceKey, static_cast<spec::TextParamId>(textParamIdEnum), text) ? 1 : 0;
}

void abdm_set_transport(double bpm, int playing) noexcept
{
    state().session.setTransport(bpm, playing != 0);
}

void abdm_process_audio(const float* inL,
                        const float* inR,
                        float* outL,
                        float* outR,
                        int numSamples) noexcept
{
    if (numSamples <= 0 || outL == nullptr || outR == nullptr) return;
    auto& st = state();
    st.session.beginAudioCallback();
    st.session.processBlock(inL, inR, outL, outR, static_cast<std::uint32_t>(numSamples));
    st.session.endAudioCallback();
}

int abdm_read_scope(float* dst, int maxSamples) noexcept
{
    if (maxSamples <= 0 || dst == nullptr) return 0;
    return static_cast<int>(state().session.readScope(dst, static_cast<std::size_t>(maxSamples)));
}

float abdm_get_peak_rms() noexcept
{
    return state().session.peakRms();
}

void abdm_set_cpu_meter_enabled(int enabled) noexcept
{
    state().session.setCpuMeterEnabled(enabled != 0);
}

float abdm_get_total_cpu_pct() noexcept
{
    return state().session.totalCpuPct();
}

int abdm_read_node_cpu(std::uint32_t* dstKeys, float* dstPct, int maxNodes) noexcept
{
    if (dstKeys == nullptr || dstPct == nullptr || maxNodes <= 0) return 0;
    return static_cast<int>(state().session.readNodeCpu(dstKeys, dstPct, static_cast<std::size_t>(maxNodes)));
}

void abdm_set_signal_probe_target(std::uint32_t instanceKey, std::uint16_t portIndex, int input) noexcept
{
    state().session.setSignalProbeTarget(instanceKey, portIndex, input != 0);
}

void abdm_clear_target() noexcept
{
    state().session.clearTarget();
}

int abdm_read_signal_probe(float* value, float* peak, int* activeChannels) noexcept
{
    if (value == nullptr || peak == nullptr || activeChannels == nullptr) return 0;
    const auto snapshot = state().session.readSignalProbe();
    *value = snapshot.value;
    *peak = snapshot.peak;
    *activeChannels = std::clamp(static_cast<int>(snapshot.activeChannels), 1, static_cast<int>(kMaxPolyVoices));
    return snapshot.valid ? 1 : 0;
}

int abdm_read_tuner(float* outFreqHz, float* outCents, int* outMidiNote) noexcept
{
    float f = 0.0f, c = 0.0f;
    std::int32_t m = -1;
    const bool ok = state().session.readTunerTelemetry(f, c, m);
    if (outFreqHz != nullptr) *outFreqHz = f;
    if (outCents != nullptr) *outCents = c;
    if (outMidiNote != nullptr) *outMidiNote = static_cast<int>(m);
    return ok ? 1 : 0;
}

int abdm_read_cv_meter(float* outCurrentV, float* outMinV, float* outMaxV, float* outPeakToPeakV, int* outMode) noexcept
{
    float cur = 0.0f, mn = 0.0f, mx = 0.0f, pp = 0.0f;
    std::int32_t mode = 0;
    const bool ok = state().session.readCvMeterTelemetry(cur, mn, mx, pp, mode);
    if (outCurrentV != nullptr) *outCurrentV = cur;
    if (outMinV != nullptr) *outMinV = mn;
    if (outMaxV != nullptr) *outMaxV = mx;
    if (outPeakToPeakV != nullptr) *outPeakToPeakV = pp;
    if (outMode != nullptr) *outMode = static_cast<int>(mode);
    return ok ? 1 : 0;
}

int abdm_set_module_tuning(std::uint32_t instanceKey, const float* table128, int count) noexcept
{
    return state().session.setModuleTuning(instanceKey, table128, count > 0 ? static_cast<std::size_t>(count) : 0) ? 1 : 0;
}

int abdm_read_dual_scope(float* dstA, float* dstB, int maxSamples, int* outMode, float* outGain) noexcept
{
    int mode = 0;
    float gain = 1.0f;
    const std::size_t n = state().session.readDualScope(dstA, dstB, maxSamples > 0 ? static_cast<std::size_t>(maxSamples) : 0, mode, gain);
    if (outMode != nullptr) *outMode = mode;
    if (outGain != nullptr) *outGain = gain;
    return static_cast<int>(n);
}

int abdm_read_fft_samples(float* dst, int maxSamples, float* outGain) noexcept
{
    float gain = 1.0f;
    const std::size_t n = state().session.readFftSamples(dst, maxSamples > 0 ? static_cast<std::size_t>(maxSamples) : 0, gain);
    if (outGain != nullptr) *outGain = gain;
    return static_cast<int>(n);
}

int abdm_set_module_sample(std::uint32_t instanceKey,
                           const float* left,
                           const float* right,
                           int numFrames,
                           double sampleRate) noexcept
{
    if (instanceKey == 0 || left == nullptr || numFrames <= 0) return 0;
    return state().session.setModuleSample(
               instanceKey, left, right, static_cast<std::size_t>(numFrames), sampleRate)
        ? 1
        : 0;
}

int abdm_drain_midi_out(std::uint8_t* dst, int maxEvents) noexcept
{
    if (dst == nullptr || maxEvents <= 0) return 0;

    struct WireEvent
    {
        std::uint8_t kind;
        std::uint8_t channel;
        std::uint16_t pad0;
        std::int32_t note;
        std::int32_t controller;
        float value;
        std::uint64_t portHash;
        std::uint32_t sourceKey;
        std::uint32_t pad1;
    };
    static_assert(sizeof(WireEvent) == 32, "MIDI out wire event must stay 32 bytes");
    static_assert(std::is_trivially_copyable_v<WireEvent>, "MIDI out wire event must be trivially copyable");

    std::array<MidiEvent, 64> events{};
    const std::size_t requested = std::min<std::size_t>(static_cast<std::size_t>(maxEvents), events.size());
    const std::size_t count = state().session.drainMidiOut(events.data(), requested);
    for (std::size_t i = 0; i < count; ++i)
    {
        const auto& ev = events[i];
        const WireEvent wire{
            static_cast<std::uint8_t>(ev.kind),
            static_cast<std::uint8_t>(std::min<std::uint16_t>(ev.channel, 16)),
            0,
            ev.note,
            ev.controller,
            ev.value,
            ev.portHash,
            ev.sourceKey,
            0};
        std::memcpy(dst + i * sizeof(WireEvent), &wire, sizeof(WireEvent));
    }
    return static_cast<int>(count);
}

} // extern "C"
