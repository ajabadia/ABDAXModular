#include "Core/AbdmWasmBridge.h"
#include "Core/ModularSession.h"
#include "Generated/ModuleSpecs.gen.h"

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
    st.session.prepare(sampleRate, 512);
    st.session.loadDefaultClassicMonoBass();
}

void abdm_reset_graph_builder() noexcept
{
    auto& st = state();
    st.pendingModules.clear();
    st.pendingWires.clear();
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

int abdm_builder_commit(std::uint32_t audioInKey, std::uint32_t audioOutKey) noexcept
{
    auto& st = state();
    const bool ok = st.session.applyGraph(st.pendingModules, st.pendingWires, {}, audioInKey, audioOutKey);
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

} // extern "C"
