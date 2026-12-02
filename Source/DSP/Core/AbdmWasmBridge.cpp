#include "Core/AbdmWasmBridge.h"
#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Generated/ModuleSpecs.gen.h"
#include "Modules/Wave1Modules.h"

#include <algorithm>
#include <atomic>
#include <cmath>
#include <memory>
#include <unordered_map>
#include <vector>

namespace {

using namespace abd::axmod;
using namespace abd::axmod::dsp;

struct BridgeState
{
    GraphEngine engine{};
    double sampleRate{48000.0};
    std::vector<GraphNodeSpec> pendingNodes{};
    std::vector<GraphWireSpec> pendingWires{};
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> liveInstances{};
    std::vector<std::shared_ptr<MidiCvModule>> midiModules{};
    std::shared_ptr<VuScopeModule> scopeModule{};
    std::atomic<float> lastPeakRms{0.0f};
};

BridgeState& state() noexcept
{
    static BridgeState s;
    return s;
}

void countPorts(spec::ModuleId id, std::uint16_t& numIn, std::uint16_t& numOut) noexcept
{
    const auto& ms = spec::moduleSpec(id);
    numIn = 0;
    numOut = 0;
    for (std::uint16_t i = 0; i < ms.portCount; ++i)
    {
        if (spec::kPorts[ms.firstPort + i].direction == spec::PortDirection::in) ++numIn;
        else ++numOut;
    }
}

void applySpecDefaults(IModuleDsp& mod, spec::ModuleId id) noexcept
{
    const auto& ms = spec::moduleSpec(id);
    for (std::uint16_t i = 0; i < ms.paramCount; ++i)
    {
        const auto& ps = spec::kParams[ms.firstParam + i];
        mod.setParam(ps.id, ps.defaultValue);
    }
}

void loadDefaultClassicMonoBass() noexcept
{
    abdm_reset_graph_builder();
    abdm_builder_add_module(1, static_cast<std::uint32_t>(spec::ModuleId::midi_cv));
    abdm_builder_add_module(2, static_cast<std::uint32_t>(spec::ModuleId::vco));
    abdm_builder_add_module(3, static_cast<std::uint32_t>(spec::ModuleId::mixer));
    abdm_builder_add_module(4, static_cast<std::uint32_t>(spec::ModuleId::vcf));
    abdm_builder_add_module(5, static_cast<std::uint32_t>(spec::ModuleId::adsr));
    abdm_builder_add_module(6, static_cast<std::uint32_t>(spec::ModuleId::vca));
    abdm_builder_add_module(7, static_cast<std::uint32_t>(spec::ModuleId::vu_scope));
    abdm_builder_add_module(8, static_cast<std::uint32_t>(spec::ModuleId::audio_out));

    abdm_builder_add_wire(1, 0, 2, 0, 0);
    abdm_builder_add_wire(1, 1, 5, 0, 0);
    abdm_builder_add_wire(2, 0, 3, 0, 1);
    abdm_builder_add_wire(3, 0, 4, 0, 0);
    abdm_builder_add_wire(5, 0, 4, 1, 0);
    abdm_builder_add_wire(5, 0, 6, 1, 0);
    abdm_builder_add_wire(4, 0, 6, 0, 0);
    abdm_builder_add_wire(6, 0, 7, 0, 1);
    abdm_builder_add_wire(7, 0, 8, 0, 0);
    abdm_builder_add_wire(7, 0, 8, 1, 0);

    abdm_builder_commit(0, 8);
    abdm_set_param(2, static_cast<std::uint32_t>(spec::ParamId::vco_coarse), -12.0f);
    abdm_set_param(4, static_cast<std::uint32_t>(spec::ParamId::vcf_cutoff), 620.0f);
    abdm_set_param(4, static_cast<std::uint32_t>(spec::ParamId::vcf_resonance), 0.35f);
    abdm_set_param(4, static_cast<std::uint32_t>(spec::ParamId::vcf_drive), 0.2f);
    abdm_set_param(4, static_cast<std::uint32_t>(spec::ParamId::vcf_cv_amount), 0.65f);
}

} // namespace

extern "C" {

void abdm_init_engine(double sampleRate) noexcept
{
    auto& st = state();
    st.sampleRate = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    st.liveInstances.clear();
    st.lastPeakRms.store(0.0f, std::memory_order_relaxed);
    st.engine.prepare(st.sampleRate, 512);
    loadDefaultClassicMonoBass();
}

void abdm_reset_graph_builder() noexcept
{
    auto& st = state();
    st.pendingNodes.clear();
    st.pendingWires.clear();
}

int abdm_builder_add_module(std::uint32_t instanceKey, std::uint32_t moduleIdEnum) noexcept
{
    if (moduleIdEnum >= spec::kModules.size()) return 0;
    auto& st = state();
    const auto mid = static_cast<spec::ModuleId>(moduleIdEnum);

    std::shared_ptr<IModuleDsp> mod;
    const auto it = st.liveInstances.find(instanceKey);
    if (it != st.liveInstances.end() && it->second && it->second->id() == mid)
    {
        mod = it->second;
    }
    else
    {
        mod = createWave1Module(mid);
        if (!mod) return 0;
        applySpecDefaults(*mod, mid);
        mod->prepare(st.sampleRate, static_cast<std::uint32_t>(kSubBlockSize));
    }

    std::uint16_t numIn = 0;
    std::uint16_t numOut = 0;
    countPorts(mid, numIn, numOut);
    st.pendingNodes.push_back(GraphNodeSpec{instanceKey, mid, numIn, numOut, mod});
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
    std::unordered_map<std::uint32_t, std::shared_ptr<IModuleDsp>> nextMap;
    std::vector<std::shared_ptr<MidiCvModule>> nextMidi;
    std::shared_ptr<VuScopeModule> nextScope;

    for (const auto& node : st.pendingNodes)
    {
        nextMap[node.instanceKey] = node.module;
        if (node.moduleId == spec::ModuleId::midi_cv)
        {
            if (auto m = std::dynamic_pointer_cast<MidiCvModule>(node.module)) nextMidi.push_back(m);
        }
        else if (node.moduleId == spec::ModuleId::vu_scope && !nextScope)
        {
            nextScope = std::dynamic_pointer_cast<VuScopeModule>(node.module);
        }
    }

    auto compiled = CompiledGraph::build(st.pendingNodes, st.pendingWires, audioInKey, audioOutKey);
    st.engine.publishGraph(std::move(compiled));
    st.liveInstances = std::move(nextMap);
    st.midiModules = std::move(nextMidi);
    st.scopeModule = std::move(nextScope);
    return 1;
}

void abdm_note_on(int midiNote, float velocity01) noexcept
{
    for (auto& m : state().midiModules)
    {
        if (m) m->noteOn(midiNote, velocity01);
    }
}

void abdm_note_off(int midiNote) noexcept
{
    for (auto& m : state().midiModules)
    {
        if (m) m->noteOff(midiNote);
    }
}

void abdm_all_notes_off() noexcept
{
    for (auto& m : state().midiModules)
    {
        if (m) m->reset();
    }
}

int abdm_set_param(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept
{
    if (paramIdEnum == 0 || paramIdEnum >= spec::kParams.size() + 1) return 0;
    return state().engine.pushParamChange(instanceKey, static_cast<spec::ParamId>(paramIdEnum), value) ? 1 : 0;
}

void abdm_set_transport(double bpm, int playing) noexcept
{
    state().engine.setTransport(bpm, playing != 0);
}

void abdm_process_audio(const float* inL,
                        const float* inR,
                        float* outL,
                        float* outR,
                        int numSamples) noexcept
{
    if (numSamples <= 0 || outL == nullptr || outR == nullptr) return;
    auto& st = state();
    st.engine.processBlock(inL, inR, outL, outR, static_cast<std::uint32_t>(numSamples));

    double sumSq = 0.0;
    for (int i = 0; i < numSamples; ++i)
    {
        const float mono = 0.5f * (outL[i] + outR[i]);
        sumSq += static_cast<double>(mono) * static_cast<double>(mono);
    }
    const float blockRms = static_cast<float>(std::sqrt(sumSq / static_cast<double>(numSamples)));
    const float prevRms = st.lastPeakRms.load(std::memory_order_relaxed);
    const float nextRms = (blockRms > prevRms) ? blockRms : (prevRms * 0.92f + blockRms * 0.08f);
    st.lastPeakRms.store(nextRms, std::memory_order_relaxed);
}

int abdm_read_scope(float* dst, int maxSamples) noexcept
{
    if (maxSamples <= 0 || dst == nullptr) return 0;
    auto scope = state().scopeModule;
    if (!scope) return 0;
    return static_cast<int>(scope->readScope(dst, static_cast<std::size_t>(maxSamples)));
}

float abdm_get_peak_rms() noexcept
{
    return state().lastPeakRms.load(std::memory_order_relaxed);
}

} // extern "C"
