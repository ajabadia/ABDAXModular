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
}

int abdm_builder_add_module(std::uint32_t instanceKey, std::uint32_t moduleIdEnum) noexcept
{
    if (instanceKey == 0 || moduleIdEnum >= spec::kModules.size()) return 0;
    state().pendingModules.emplace_back(instanceKey, static_cast<spec::ModuleId>(moduleIdEnum));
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
                                          st.pendingMidiOutRoutes);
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
