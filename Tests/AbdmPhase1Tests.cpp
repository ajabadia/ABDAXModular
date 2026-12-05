#include "Core/AbdmMacroMapping.h"
#include "Core/AbdmSystemSettings.h"
#include "Core/AbdmWasmBridge.h"
#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Core/ModularSession.h"
#include "Modules/KsolotiModules.h"
#include "Modules/Wave1Modules.h"
#include "Modules/UtilityModules.h"
#include "Modules/Wave10Modules.h"
#include "Modules/Wave13Modules.h"

#include <array>
#include <cmath>
#include <cstring>
#include <iostream>
#include <limits>
#include <memory>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using namespace abd::axmod;
using namespace abd::axmod::dsp;

void check(bool cond, const char* msg)
{
    if (!cond) throw std::runtime_error(msg);
}

// Mock source that responds to vco_coarse as amplitude for param test
class ParamSourceNode final : public IModuleDsp
{
public:
    explicit ParamSourceNode(float val) : value_(val) {}
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vco; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId p, float v) noexcept override
    {
        if (p == spec::ParamId::vco_coarse) value_ = v;
    }
    void process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept override
    {
        if (!outputs) return;
        const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[0][i] = value_;
    }

    float value_{0.0f};
};

class GainSumNode final : public IModuleDsp
{
public:
    explicit GainSumNode(float gain) : gain_(gain) {}
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mixer; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override
    {
        if (!inputs || !outputs) return;
        const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[0].data[0][i] = (inputs[0].data[0][i] + inputs[1].data[0][i]) * gain_;
        }
    }

private:
    float gain_{1.0f};
};

class StereoOutPassNode final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_out; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override
    {
        if (!inputs || !outputs) return;
        const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[0].data[0][i] = inputs[0].data[0][i];
            outputs[1].data[0][i] = inputs[1].data[0][i];
        }
    }
};

class StereoInPassNode final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::audio_in; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override
    {
        if (!inputs || !outputs) return;
        const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[0].data[0][i] = inputs[0].data[0][i];
            outputs[1].data[0][i] = inputs[1].data[0][i];
        }
    }
};

void testTopologicalOrder()
{
    auto src = std::make_shared<ParamSourceNode>(0.25f);
    auto mid = std::make_shared<GainSumNode>(2.0f);
    auto out = std::make_shared<StereoOutPassNode>();

    // Intentionally scrambled node order: out(3), mid(2), src(1)
    std::vector<GraphNodeSpec> nodes{
        {3, spec::ModuleId::audio_out, 2, 0, out},
        {2, spec::ModuleId::mixer, 2, 1, mid},
        {1, spec::ModuleId::vco, 0, 1, src},
    };
    std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false},
        {2, 0, 3, 0, false},
        {2, 0, 3, 1, false},
    };

    auto g = CompiledGraph::build(nodes, wires, 0, 3);
    check(g->executionOrderKeys() == std::vector<std::uint32_t>({1, 2, 3}), "topological order must be [1, 2, 3]");
    check(g->feedbackWireCount() == 0, "DAG must have 0 feedback wires");

    std::vector<float> outL(16, 0.0f), outR(16, 0.0f);
    g->prepare(48000.0, 16);
    g->processSubBlock(ProcessContext{48000.0, 16, 120.0, false}, nullptr, nullptr, outL.data(), outR.data());
    check(std::abs(outL[0] - 0.5f) < 1e-5f, "0.25 * 2.0 must arrive with zero sub-block delay");
    check(std::abs(outR[15] - 0.5f) < 1e-5f, "fan-out to R must equal 0.5");
}

void testSingleInputAndNormalledOverride()
{
    auto nrmSrc = std::make_shared<ParamSourceNode>(0.1f);
    auto manSrc = std::make_shared<ParamSourceNode>(0.4f);
    auto out = std::make_shared<StereoOutPassNode>();

    std::vector<GraphNodeSpec> nodes{
        {1, spec::ModuleId::vco, 0, 1, nrmSrc},
        {2, spec::ModuleId::vco, 0, 1, manSrc},
        {3, spec::ModuleId::audio_out, 2, 0, out},
    };
    // Manual added first, normalled second -> manual MUST win
    std::vector<GraphWireSpec> wires{
        {2, 0, 3, 0, false},
        {1, 0, 3, 0, true},
    };
    auto g = CompiledGraph::build(nodes, wires, 0, 3);
    check(g->wireCount() == 1, "single wire per input enforced");

    std::vector<float> outL(16, 0.0f), outR(16, 0.0f);
    g->prepare(48000.0, 16);
    g->processSubBlock(ProcessContext{48000.0, 16, 120.0, false}, nullptr, nullptr, outL.data(), outR.data());
    check(std::abs(outL[0] - 0.4f) < 1e-5f, "manual wire must beat normalled");
}

void testFeedbackCycleDelay()
{
    auto src = std::make_shared<ParamSourceNode>(0.5f);
    auto mixA = std::make_shared<GainSumNode>(0.5f);
    auto mixB = std::make_shared<GainSumNode>(1.0f);
    auto out = std::make_shared<StereoOutPassNode>();

    std::vector<GraphNodeSpec> nodes{
        {1, spec::ModuleId::vco, 0, 1, src},
        {2, spec::ModuleId::mixer, 2, 1, mixA},
        {3, spec::ModuleId::mixer, 2, 1, mixB},
        {4, spec::ModuleId::audio_out, 2, 0, out},
    };
    std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false}, // src -> mixA.0
        {3, 0, 2, 1, false}, // mixB -> mixA.1 (cycle!)
        {2, 0, 3, 0, false}, // mixA -> mixB.0
        {2, 0, 4, 0, false}, // mixA -> out.L
    };

    auto g = CompiledGraph::build(nodes, wires, 0, 4);
    check(g->feedbackWireCount() == 1, "cycle must produce exactly 1 feedback delay wire");

    std::vector<float> outL(16, 0.0f), outR(16, 0.0f);
    g->prepare(48000.0, 16);
    // Sub-block 0: prevOut is 0 => mixA = (0.5 + 0) * 0.5 = 0.25
    g->processSubBlock(ProcessContext{48000.0, 16, 120.0, false}, nullptr, nullptr, outL.data(), outR.data());
    check(std::abs(outL[0] - 0.25f) < 1e-5f, "sub-block 0 feedback must be 0 -> output 0.25");
    // Sub-block 1: prevOut of mixB = 0.25 => mixA = (0.5 + 0.25) * 0.5 = 0.375
    g->processSubBlock(ProcessContext{48000.0, 16, 120.0, false}, nullptr, nullptr, outL.data(), outR.data());
    check(std::abs(outL[0] - 0.375f) < 1e-5f, "sub-block 1 must accumulate 1-sub-block delayed feedback");
}

void testRcuSwapAndParamQueue()
{
    GraphEngine engine;
    engine.prepare(48000.0, 64);
    engine.setDcBlockerEnabled(false);
    engine.setLimiterEnabled(false);

    auto makeGraph = [](float val) {
        auto src = std::make_shared<ParamSourceNode>(val);
        auto out = std::make_shared<StereoOutPassNode>();
        std::vector<GraphNodeSpec> nodes{
            {10, spec::ModuleId::vco, 0, 1, src},
            {20, spec::ModuleId::audio_out, 2, 0, out},
        };
        std::vector<GraphWireSpec> wires{{10, 0, 20, 0, false}, {10, 0, 20, 1, false}};
        return CompiledGraph::build(nodes, wires, 0, 20);
    };

    engine.publishGraph(makeGraph(0.2f));
    std::vector<float> l(32, 0.0f), r(32, 0.0f);
    engine.processBlock(nullptr, nullptr, l.data(), r.data(), 32);
    check(std::abs(l[0] - 0.2f) < 1e-5f, "graph 1 initial output");

    check(engine.pushParamChange(10, spec::ParamId::vco_coarse, 0.6f), "param push ok");
    engine.processBlock(nullptr, nullptr, l.data(), r.data(), 32);
    check(std::abs(l[0] - 0.6f) < 1e-5f, "SPSC param update reflected on audio thread");

    const auto prevEpoch = engine.audioEpoch();
    engine.publishGraph(makeGraph(0.3f));
    check(engine.retiredCount() == 0, "retired graph reclaimed cleanly when audio thread is idle");
    engine.processBlock(nullptr, nullptr, l.data(), r.data(), 32);
    check(engine.audioEpoch() > prevEpoch, "audio epoch advances");
    check(std::abs(r[31] - 0.3f) < 1e-5f, "graph 2 active output");
}

void testResilienceSampleRatesBlocksAndNan()
{
    const std::vector<double> sampleRates{44100.0, 48000.0, 88200.0, 96000.0, 192000.0};
    const std::vector<std::uint32_t> blockSizes{0, 1, 7, 16, 32, 127, 512, 4096};

    for (double sr : sampleRates)
    {
        GraphEngine engine;
        engine.prepare(sr, 4096);
        auto inNode = std::make_shared<StereoInPassNode>();
        auto outNode = std::make_shared<StereoOutPassNode>();
        std::vector<GraphNodeSpec> nodes{
            {1, spec::ModuleId::audio_in, 0, 2, inNode},
            {2, spec::ModuleId::audio_out, 2, 0, outNode},
        };
        std::vector<GraphWireSpec> wires{{1, 0, 2, 0, false}, {1, 1, 2, 1, false}};
        engine.publishGraph(CompiledGraph::build(nodes, wires, 1, 2));

        for (std::uint32_t bs : blockSizes)
        {
            std::vector<float> inL(bs, 4.0f), inR(bs, -4.0f), outL(bs, 0.0f), outR(bs, 0.0f);
            if (bs > 0)
            {
                inL[0] = std::numeric_limits<float>::quiet_NaN();
                inR[bs - 1] = std::numeric_limits<float>::infinity();
            }
            engine.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), bs);
            for (std::uint32_t i = 0; i < bs; ++i)
            {
                check(std::isfinite(outL[i]) && std::isfinite(outR[i]), "output must remain finite");
                check(std::abs(outL[i]) <= 1.0f && std::abs(outR[i]) <= 1.0f, "limiter ceiling prevents clipping > 1.0");
            }
        }
    }
}

void testDcBlockerAttenuatesStaticDc()
{
    GraphEngine engine;
    engine.prepare(48000.0, 512);
    auto inNode = std::make_shared<StereoInPassNode>();
    auto outNode = std::make_shared<StereoOutPassNode>();
    std::vector<GraphNodeSpec> nodes{
        {1, spec::ModuleId::audio_in, 0, 2, inNode},
        {2, spec::ModuleId::audio_out, 2, 0, outNode},
    };
    std::vector<GraphWireSpec> wires{{1, 0, 2, 0, false}, {1, 1, 2, 1, false}};
    engine.publishGraph(CompiledGraph::build(nodes, wires, 1, 2));

    std::vector<float> inL(512, 0.5f), inR(512, 0.5f), outL(512, 0.0f), outR(512, 0.0f);
    for (int blk = 0; blk < 200; ++blk)
    {
        engine.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 512);
    }
    check(std::abs(outL.back()) < 0.01f, "5 Hz DC blocker must attenuate constant DC offset");
}

void testClassicMonoBassEndToEnd()
{
    auto midi = std::dynamic_pointer_cast<MidiCvModule>(createWave1Module(spec::ModuleId::midi_cv));
    auto vco = createWave1Module(spec::ModuleId::vco);
    auto mixer = createWave1Module(spec::ModuleId::mixer);
    auto vcf = createWave1Module(spec::ModuleId::vcf);
    auto adsr = createWave1Module(spec::ModuleId::adsr);
    auto vca = createWave1Module(spec::ModuleId::vca);
    auto vu = std::dynamic_pointer_cast<VuScopeModule>(createWave1Module(spec::ModuleId::vu_scope));
    auto out = createWave1Module(spec::ModuleId::audio_out);
    auto lfo = createWave1Module(spec::ModuleId::lfo);
    auto clk = createWave1Module(spec::ModuleId::clock_sync);
    check(midi && vco && mixer && vcf && adsr && vca && vu && out && lfo && clk, "all Wave 1 modules constructible");

    vco->setParam(spec::ParamId::vco_waveform, 2.0f);
    vco->setParam(spec::ParamId::vco_coarse, -12.0f);
    mixer->setParam(spec::ParamId::mixer_gain_1, 0.6f);
    mixer->setParam(spec::ParamId::mixer_master, 0.8f);
    vcf->setParam(spec::ParamId::vcf_mode, 0.0f);
    vcf->setParam(spec::ParamId::vcf_cutoff, 620.0f);
    vcf->setParam(spec::ParamId::vcf_resonance, 0.35f);
    vcf->setParam(spec::ParamId::vcf_drive, 0.2f);
    vcf->setParam(spec::ParamId::vcf_cv_amount, 0.65f);
    adsr->setParam(spec::ParamId::adsr_attack, 0.01f);
    adsr->setParam(spec::ParamId::adsr_decay, 0.3f);
    adsr->setParam(spec::ParamId::adsr_sustain, 0.7f);
    adsr->setParam(spec::ParamId::adsr_release, 0.4f);
    vca->setParam(spec::ParamId::vca_gain, 0.8f);
    vca->setParam(spec::ParamId::vca_cv_amount, 1.0f);
    out->setParam(spec::ParamId::audio_out_level, 0.8f);

    std::vector<GraphNodeSpec> nodes{
        {1, spec::ModuleId::midi_cv, 0, 5, midi},
        {2, spec::ModuleId::vco, 4, 2, vco},
        {3, spec::ModuleId::mixer, 4, 1, mixer},
        {4, spec::ModuleId::vcf, 4, 1, vcf},
        {5, spec::ModuleId::adsr, 2, 2, adsr},
        {6, spec::ModuleId::vca, 2, 1, vca},
        {7, spec::ModuleId::vu_scope, 1, 1, vu},
        {8, spec::ModuleId::audio_out, 2, 0, out},
    };
    std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false}, // midi.v_oct -> vco.v_oct
        {1, 1, 5, 0, false}, // midi.gate -> adsr.gate
        {2, 0, 3, 0, true},  // vco.out -> mixer.in_1 (normalled)
        {3, 0, 4, 0, false}, // mixer.out -> vcf.in
        {5, 0, 4, 1, false}, // adsr.env -> vcf.cutoff_cv
        {5, 0, 6, 1, false}, // adsr.env -> vca.cv
        {4, 0, 6, 0, false}, // vcf.out -> vca.in
        {6, 0, 7, 0, true},  // vca.out -> vu.in (normalled)
        {7, 0, 8, 0, false}, // vu.thru -> audio_out.in_l
        {7, 0, 8, 1, false}, // vu.thru -> audio_out.in_r
    };

    GraphEngine engine;
    engine.prepare(48000.0, 512);
    engine.publishGraph(CompiledGraph::build(nodes, wires, 0, 8));

    std::vector<float> outL(512, 0.0f), outR(512, 0.0f);
    midi->noteOn(36, 0.9f); // C2 bass note

    double sumSq = 0.0;
    float maxPeak = 0.0f;
    for (int blk = 0; blk < 24; ++blk)
    {
        engine.processBlock(nullptr, nullptr, outL.data(), outR.data(), 512);
        for (float s : outL)
        {
            check(std::isfinite(s), "classic_mono_bass sample must be finite");
            sumSq += static_cast<double>(s) * static_cast<double>(s);
            maxPeak = std::max(maxPeak, std::abs(s));
        }
    }
    const double noteRms = std::sqrt(sumSq / (24.0 * 512.0));
    std::cout << "classic_mono_bass sustain RMS=" << noteRms << " peak=" << maxPeak << "\n";
    check(noteRms > 0.02, "classic_mono_bass must produce audible RMS");
    check(maxPeak <= 1.0f, "limiter prevents clipping");

    std::vector<float> scopeBuf(256, 0.0f);
    check(vu->readScope(scopeBuf.data(), scopeBuf.size()) > 0, "vu_scope tap must receive waveform");

    midi->noteOff(36);
    double tailSq = 0.0;
    for (int blk = 0; blk < 180; ++blk)
    {
        engine.processBlock(nullptr, nullptr, outL.data(), outR.data(), 512);
        if (blk >= 170)
        {
            for (float s : outL) tailSq += static_cast<double>(s) * static_cast<double>(s);
        }
    }
    const double tailRms = std::sqrt(tailSq / (10.0 * 512.0));
    check(tailRms < noteRms * 0.15, "ADSR release must decay after noteOff");
}

void testWasmCAbiEndToEnd()
{
    abdm_init_engine(48000.0);
    abdm_note_on(36, 0.9f);
    std::vector<float> outL(128, 0.0f), outR(128, 0.0f), scope(128, 0.0f);
    for (int i = 0; i < 96; ++i)
    {
        abdm_process_audio(nullptr, nullptr, outL.data(), outR.data(), 128);
    }
    check(abdm_get_peak_rms() > 0.01f, "C ABI default Classic Mono Bass must sound");
    check(abdm_read_scope(scope.data(), 128) > 0, "C ABI scope tap must yield samples");
    abdm_all_notes_off();
}

void testWasmMidiOutDrain()
{
    abdm_init_engine(48000.0);
    abdm_reset_graph_builder();
    check(abdm_builder_add_module(1, static_cast<std::uint32_t>(spec::ModuleId::midi_cv)) != 0, "wasm builder midi_cv");
    check(abdm_builder_add_module(2, static_cast<std::uint32_t>(spec::ModuleId::midi_out)) != 0, "wasm builder midi_out");
    for (std::uint16_t port = 0; port < 4; ++port)
        check(abdm_builder_add_wire(1, port, 2, port, 0) != 0, "wasm builder wire midi_out");
    const std::uint64_t portHash = hashPortId("web-midi-out");
    check(abdm_builder_set_midi_out_route(2, portHash, 3) != 0, "wasm builder midi out route");
    check(abdm_builder_commit(0, 0) != 0, "wasm builder commit midi_out");
    abdm_note_on(60, 0.8f);

    std::array<float, 32> outL{}, outR{};
    abdm_process_audio(nullptr, nullptr, outL.data(), outR.data(), 32);
    std::array<std::uint8_t, 32 * 8> raw{};
    const int count = abdm_drain_midi_out(raw.data(), 8);
    check(count > 0, "wasm drain must return midi_out events");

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
    WireEvent event{};
    std::memcpy(&event, raw.data(), sizeof(event));
    check(event.kind == static_cast<std::uint8_t>(MidiEvent::Kind::noteOn), "wasm drain note on kind");
    check(event.note == 60, "wasm drain note");
    check(event.channel == 3, "wasm drain channel");
    check(event.portHash == portHash, "wasm drain port hash");
    check(event.sourceKey == 2, "wasm drain source instance key");
    abdm_all_notes_off();
}

void testSystemSettingsScaffoldAndJson()
{
    const auto tempRoot = std::filesystem::temp_directory_path() / "abdm_settings_test_dir";
    std::error_code ec;
    std::filesystem::remove_all(tempRoot, ec);
    check(abd::axmod::core::AbdmSystemSettings::ensureWorkingDirScaffold(tempRoot.string()), "ensureWorkingDirScaffold must succeed");
    for (const char* sub : {"Patches", "Banks", "Modules", "Exports", "MidiLearn"})
    {
        check(std::filesystem::is_directory(tempRoot / sub), "missing workingDir subfolder");
    }
    abd::axmod::core::AbdmSystemSettings s;
    s.workingDirectory = R"(C:\Audio\ABDAX)";
    s.locale = "en";
    s.colorScheme = "light";
    const auto json = s.toJson();
    check(json.find("\"workingDirectory\": \"C:\\\\Audio\\\\ABDAX\"") != std::string::npos, "workingDirectory json escaped");
    check(json.find("\"locale\": \"en\"") != std::string::npos, "locale json serialized");
    std::filesystem::remove_all(tempRoot, ec);
}

void testMacroMappingSsotAndDirtyMask()
{
    using namespace abd::axmod;
    const auto* cutoffSpec = core::findParamSpec(spec::ParamId::vcf_cutoff);
    check(cutoffSpec != nullptr, "vcf_cutoff spec must exist");
    const float mid = core::denormalizeParam(*cutoffSpec, 0.5f);
    check(mid > cutoffSpec->minValue && mid < cutoffSpec->maxValue, "mid cutoff within bounds");
    const float back = core::normalizeParam(*cutoffSpec, mid);
    check(std::abs(back - 0.5f) < 0.002f, "normalizeParam(denormalizeParam) round-trip");

    core::MacroTargetTable table;
    table.setTarget(2, 42, static_cast<std::uint16_t>(spec::ParamId::vcf_cutoff));
    const auto slot = table.getTarget(2);
    check(slot.instanceKey == 42 && slot.paramId == static_cast<std::uint16_t>(spec::ParamId::vcf_cutoff), "macro slot bound");
    table.markDirtyUi(2);
    table.markDirtyUi(15);
    check(table.consumeDirtyUiMask() == ((1u << 2) | (1u << 15)), "dirty mask sets bits");
    check(table.consumeDirtyUiMask() == 0u, "consumeDirtyUiMask clears bits");
}

void testPolyphonicVoiceAllocation()
{
    auto midi = std::dynamic_pointer_cast<MidiCvModule>(createWave1Module(spec::ModuleId::midi_cv));
    check(midi != nullptr, "midi_cv must construct for polyphony test");
    midi->setParam(spec::ParamId::midi_cv_voices, 4.0f);
    midi->prepare(48000.0, 64);
    midi->reset();

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    PortBus outputs[5]{};

    const auto gateForNote = [&outputs](int note) {
        const float expected = static_cast<float>(note - 60) / 12.0f;
        for (int channel = 0; channel < static_cast<int>(kMaxPolyVoices); ++channel)
        {
            if (outputs[1].data[channel][0] > 0.5f && std::abs(outputs[0].data[channel][0] - expected) < 1e-4f)
                return true;
        }
        return false;
    };

    midi->noteOn(60, 0.8f);
    midi->noteOn(64, 0.7f);
    midi->noteOn(67, 0.6f);
    midi->process(ctx, nullptr, outputs);

    check(outputs[0].activeChannels == 4, "polyphonic bus must expose configured voices");
    check(midi->activeVoiceCount() == 3, "three simultaneous notes must occupy three voices");
    check(gateForNote(60) && gateForNote(64) && gateForNote(67), "chord notes must be assigned");
    for (int port = 0; port < 5; ++port)
    {
        for (int channel = 0; channel < 4; ++channel)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                check(std::isfinite(outputs[port].data[channel][i]), "polyphonic output must be finite");
        }
    }

    midi->noteOff(64);
    midi->process(ctx, nullptr, outputs);
    check(midi->activeVoiceCount() == 2, "noteOff must release its voice");
    check(!gateForNote(64) && gateForNote(60) && gateForNote(67), "only the released note must stop");

    midi->noteOn(72, 0.9f);
    midi->process(ctx, nullptr, outputs);
    check(midi->activeVoiceCount() == 3, "a freed voice must be reused");
    check(gateForNote(72), "new note must use the released voice");

    midi->setParam(spec::ParamId::midi_cv_voices, 3.0f);
    midi->reset();
    midi->noteOn(60, 0.8f);
    midi->noteOn(62, 0.8f);
    midi->noteOn(64, 0.8f);
    midi->noteOn(65, 0.8f);
    midi->process(ctx, nullptr, outputs);
    check(midi->activeVoiceCount() == 3, "voice stealing must keep configured voice count");
    check(!gateForNote(60), "oldest voice must be stolen");
    check(gateForNote(62) && gateForNote(64) && gateForNote(65), "newest notes must stay assigned");

    midi->setParam(spec::ParamId::midi_cv_voices, 1.0f);
    midi->reset();
    midi->noteOn(60, 0.8f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[0].activeChannels == 1, "monophonic mode must keep one channel");
    check(outputs[1].data[0][0] > 0.5f, "monophonic noteOn must open gate");
    midi->noteOn(72, 0.8f);
    midi->noteOff(60);
    midi->process(ctx, nullptr, outputs);
    check(outputs[1].data[0][0] > 0.5f, "monophonic noteOff for an old note must not cut the current note");
    midi->noteOff(72);
    midi->process(ctx, nullptr, outputs);
    check(outputs[1].data[0][0] <= 0.5f, "monophonic noteOff must close its gate");

    midi->setParam(spec::ParamId::midi_cv_voices, 3.0f);
    midi->reset();
    midi->noteOn(60, 0.8f);
    midi->process(ctx, nullptr, outputs);
    midi->noteOff(60);
    midi->process(ctx, nullptr, outputs);
    midi->setParam(spec::ParamId::midi_cv_voices, 1.0f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[1].data[0][0] <= 0.5f, "switching to mono after releasing all poly voices must clear the gate");
    check(outputs[2].data[0][0] <= 0.5f, "switching to mono after releasing all poly voices must not retrigger");
}

void testPolyphonicVoiceStealingBeyondCapacity()
{
    auto midi = std::dynamic_pointer_cast<MidiCvModule>(createWave1Module(spec::ModuleId::midi_cv));
    check(midi != nullptr, "midi_cv must construct for extended polyphony test");
    midi->setParam(spec::ParamId::midi_cv_voices, 16.0f);
    midi->prepare(48000.0, 64);
    midi->reset();

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    PortBus outputs[5]{};

    const auto gateForNote = [&outputs](int note) {
        const float expected = static_cast<float>(note - 60) / 12.0f;
        for (int channel = 0; channel < static_cast<int>(kMaxPolyVoices); ++channel)
        {
            if (outputs[1].data[channel][0] > 0.5f && std::abs(outputs[0].data[channel][0] - expected) < 1e-4f)
                return true;
        }
        return false;
    };

    for (int note = 60; note < 80; ++note) midi->noteOn(note, 0.8f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[0].activeChannels == 16, "16 voices must expose 16 channels");
    check(midi->activeVoiceCount() == 16, "more than 16 notes must stay bounded to 16 voices");
    check(!gateForNote(60) && !gateForNote(61) && !gateForNote(62) && !gateForNote(63), "oldest notes must be stolen after 16 voices");
    check(gateForNote(64) && gateForNote(79), "newest notes must remain after voice stealing");

    midi->setParam(spec::ParamId::midi_cv_voices, 8.0f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[0].activeChannels == 8, "hot voice reduction must expose 8 channels");
    check(midi->activeVoiceCount() == 8, "hot voice reduction must keep 8 active voices");
    check(gateForNote(79), "newest voice must survive hot reduction");

    midi->setParam(spec::ParamId::midi_cv_voices, 4.0f);
    midi->process(ctx, nullptr, outputs);
    check(midi->activeVoiceCount() == 4, "hot reduction to 4 must keep 4 voices");
    midi->noteOn(72, 0.9f);
    midi->process(ctx, nullptr, outputs);
    check(gateForNote(72) && !gateForNote(76), "new note must steal the oldest remaining voice");

    midi->setParam(spec::ParamId::midi_cv_voices, 16.0f);
    midi->noteOn(74, 0.7f);
    midi->noteOn(76, 0.6f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[0].activeChannels == 16, "hot voice growth must expose 16 channels");
    check(midi->activeVoiceCount() == 6, "hot voice growth must preserve and add voices");
    check(gateForNote(76), "newly added voice must be active after growth");

    midi->setParam(spec::ParamId::midi_cv_voices, 1.0f);
    midi->process(ctx, nullptr, outputs);
    check(outputs[0].activeChannels == 1, "switching to mono must collapse to one channel");
    check(outputs[1].data[0][0] > 0.5f, "mono must inherit the newest active voice");
    check(std::abs(outputs[0].data[0][0] - static_cast<float>(76 - 60) / 12.0f) < 1e-4f, "mono must inherit the newest note pitch");
    midi->noteOff(76);
    midi->process(ctx, nullptr, outputs);
    check(outputs[1].data[0][0] <= 0.5f, "mono noteOff must close the inherited gate");
}

void testPolyphonicAudioChain()
{
    auto midi = std::dynamic_pointer_cast<MidiCvModule>(createWave1Module(spec::ModuleId::midi_cv));
    auto vco = std::dynamic_pointer_cast<VcoModule>(createWave1Module(spec::ModuleId::vco));
    auto vcf = std::dynamic_pointer_cast<VcfModule>(createWave1Module(spec::ModuleId::vcf));
    auto adsr = std::dynamic_pointer_cast<AdsrModule>(createWave1Module(spec::ModuleId::adsr));
    auto vca = std::dynamic_pointer_cast<VcaModule>(createWave1Module(spec::ModuleId::vca));
    auto out = std::dynamic_pointer_cast<AudioOutModule>(createWave1Module(spec::ModuleId::audio_out));
    check(midi && vco && vcf && adsr && vca && out, "polyphonic chain modules must construct");

    midi->setParam(spec::ParamId::midi_cv_voices, 3.0f);
    vcf->setParam(spec::ParamId::vcf_cutoff, 6000.0f);
    adsr->setParam(spec::ParamId::adsr_attack, 0.001f);
    adsr->setParam(spec::ParamId::adsr_decay, 0.01f);
    adsr->setParam(spec::ParamId::adsr_sustain, 1.0f);
    adsr->setParam(spec::ParamId::adsr_release, 0.05f);
    for (auto& module : {std::shared_ptr<IModuleDsp>(midi), std::shared_ptr<IModuleDsp>(vco),
                         std::shared_ptr<IModuleDsp>(vcf), std::shared_ptr<IModuleDsp>(adsr),
                         std::shared_ptr<IModuleDsp>(vca), std::shared_ptr<IModuleDsp>(out)})
    {
        module->prepare(48000.0, 64);
        module->reset();
    }

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    PortBus midiOut[5]{};
    PortBus vcoOut[2]{};
    PortBus vcfOut[1]{};
    PortBus adsrOut[2]{};
    PortBus vcaOut[1]{};
    PortBus finalOut[2]{};

    midi->noteOn(60, 0.8f);
    midi->noteOn(64, 0.7f);
    midi->noteOn(67, 0.6f);

    float peak = 0.0f;
    for (int block = 0; block < 8; ++block)
    {
        midi->process(ctx, nullptr, midiOut);
        vco->process(ctx, midiOut, vcoOut);
        PortBus vcfInputs[4]{};
        vcfInputs[0].copyFrom(vcoOut[0]);
        vcf->process(ctx, vcfInputs, vcfOut);
        adsr->process(ctx, midiOut, adsrOut);
        PortBus vcaInputs[2]{};
        vcaInputs[0].copyFrom(vcfOut[0]);
        vcaInputs[1].copyFrom(adsrOut[0]);
        vca->process(ctx, vcaInputs, vcaOut);
        PortBus finalInputs[2]{};
        finalInputs[0].copyFrom(vcaOut[0]);
        finalInputs[1].copyFrom(vcaOut[0]);
        out->process(ctx, finalInputs, finalOut);

        check(vcoOut[0].activeChannels == 3, "VCO must output one channel per voice");
        check(vcaOut[0].activeChannels == 3, "VCA must preserve polyphonic channels");
        check(finalOut[0].activeChannels == 1, "audio_out must emit a mixed mono channel");
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            check(std::isfinite(finalOut[0].data[0][i]) && std::isfinite(finalOut[1].data[0][i]), "polyphonic chain output must be finite");
            peak = std::max(peak, std::abs(finalOut[0].data[0][i]));
        }
    }
    check(peak > 0.001f, "polyphonic chain must produce audible mixed output");

    midi->setParam(spec::ParamId::midi_cv_voices, 1.0f);
    midi->process(ctx, nullptr, midiOut);
    vco->process(ctx, midiOut, vcoOut);
    check(vcoOut[0].activeChannels == 1, "VCO must follow a hot switch to mono");
    PortBus monoInputs[2]{};
    monoInputs[0].copyFrom(vcoOut[0]);
    monoInputs[1].copyFrom(vcoOut[0]);
    out->process(ctx, monoInputs, finalOut);
    check(std::isfinite(finalOut[0].data[0][0]), "mono fallback after polyphony must stay finite");
}

void testTransportSetAndClamp()
{
    ModularSession session{};
    session.prepare(48000.0, 64);
    check(std::abs(session.transportBpm() - 120.0) < 1e-9, "default transport bpm must be 120");
    check(!session.isTransportPlaying(), "default transport must be stopped");

    session.setTransport(128.5, true);
    check(std::abs(session.transportBpm() - 128.5) < 1e-9, "setTransport must update bpm");
    check(session.isTransportPlaying(), "setTransport must update playing");

    session.setTransport(10.0, false);
    check(std::abs(session.transportBpm() - 20.0) < 1e-9, "setTransport must clamp bpm low");
    check(!session.isTransportPlaying(), "setTransport must stop playback");

    session.setTransport(500.0, true);
    check(std::abs(session.transportBpm() - 400.0) < 1e-9, "setTransport must clamp bpm high");
    check(session.isTransportPlaying(), "setTransport must restart playback");
}

void testUtilityConversionModules()
{
    auto mux = createWave1Module(spec::ModuleId::mux_4);
    auto conv = createWave1Module(spec::ModuleId::signal_conv);
    check(mux && conv, "utility conversion modules must construct");
    mux->prepare(48000.0, 64);
    conv->prepare(48000.0, 64);
    mux->reset();
    conv->reset();

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    PortBus muxInputs[5]{};
    const float muxValues[4] = {0.1f, 0.2f, 0.3f, 0.4f};
    for (int p = 0; p < 4; ++p)
    {
        muxInputs[p].activeChannels = 1;
        for (std::size_t i = 0; i < kSubBlockSize; ++i) muxInputs[p].data[0][i] = muxValues[p];
    }
    muxInputs[4].activeChannels = 1;

    PortBus muxOutput[1]{};
    mux->setParam(spec::ParamId::mux_4_select, 2.0f);
    mux->process(ctx, muxInputs, muxOutput);
    check(std::abs(muxOutput[0].data[0][0] - 0.3f) < 1e-6f, "mux_4 must select the manual channel");

    for (std::size_t i = 0; i < kSubBlockSize; ++i) muxInputs[4].data[0][i] = 1.0f;
    mux->process(ctx, muxInputs, muxOutput);
    check(std::abs(muxOutput[0].data[0][0] - 0.4f) < 1e-6f, "mux_4 CV must select the last channel");

    muxInputs[0].activeChannels = 2;
    for (std::size_t i = 0; i < kSubBlockSize; ++i)
    {
        muxInputs[0].data[0][i] = 0.1f;
        muxInputs[0].data[1][i] = 0.9f;
        muxInputs[4].data[0][i] = 0.0f;
    }
    mux->setParam(spec::ParamId::mux_4_select, 0.0f);
    mux->process(ctx, muxInputs, muxOutput);
    check(muxOutput[0].activeChannels == 2, "mux_4 must preserve polyphonic channels");
    check(std::abs(muxOutput[0].data[0][0] - 0.1f) < 1e-6f, "mux_4 voice 0 must follow channel 0");
    check(std::abs(muxOutput[0].data[1][0] - 0.9f) < 1e-6f, "mux_4 voice 1 must stay independent");

    PortBus convInput[1]{};
    PortBus convOutput[1]{};
    const auto runConv = [&](int mode, float input) {
        conv->setParam(spec::ParamId::signal_conv_mode, static_cast<float>(mode));
        for (std::size_t i = 0; i < kSubBlockSize; ++i) convInput[0].data[0][i] = input;
        conv->process(ctx, convInput, convOutput);
        return convOutput[0].data[0][0];
    };

    check(std::abs(runConv(0, -1.0f) - 0.0f) < 1e-6f, "bipolar -1 must map to unipolar 0");
    check(std::abs(runConv(0, 0.0f) - 0.5f) < 1e-6f, "bipolar 0 must map to unipolar 0.5");
    check(std::abs(runConv(0, 1.0f) - 1.0f) < 1e-6f, "bipolar 1 must map to unipolar 1");
    check(std::abs(runConv(1, 0.0f) + 1.0f) < 1e-6f, "unipolar 0 must map to bipolar -1");
    check(std::abs(runConv(1, 0.5f) - 0.0f) < 1e-6f, "unipolar 0.5 must map to bipolar 0");
    check(std::abs(runConv(1, 1.0f) - 1.0f) < 1e-6f, "unipolar 1 must map to bipolar 1");
    const float c4Norm = 261.6255653f / 20000.0f;
    check(std::abs(runConv(2, 0.0f) - c4Norm) < 1e-6f, "0 V/Oct must normalize C4");
    check(std::abs(runConv(2, 1.0f) - c4Norm * 2.0f) < 1e-6f, "1 V/Oct must double the normalized frequency");
}

void checkModuleRuntimeFinite(spec::ModuleId id, const char* name)
{
    auto module = createWave1Module(id);
    if (!module)
        throw std::runtime_error(std::string("factory returned null for ") + name);
    module->prepare(48000.0, 64);
    module->reset();

    const spec::ModuleSpec& moduleSpec = spec::moduleSpec(id);
    std::array<int, 16> inputPorts{};
    int inputCount = 0;
    int outputCount = 0;
    for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
    {
        const spec::PortSpec& port = spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p];
        if (port.direction == spec::PortDirection::in)
        {
            if (inputCount >= static_cast<int>(inputPorts.size()))
                throw std::runtime_error("too many input ports");
            inputPorts[static_cast<std::size_t>(inputCount)] = static_cast<int>(p);
            ++inputCount;
        }
        else
        {
            ++outputCount;
        }
    }
    if (inputCount == 0 && outputCount == 0)
        throw std::runtime_error(std::string("unexpected port layout for ") + name);

    for (int block = 0; block < 8; ++block)
    {
        for (int sub = 0; sub < 4; ++sub)
        {
            PortBus inputs[16]{};
            PortBus outputs[16]{};
            for (int pi = 0; pi < inputCount; ++pi)
            {
                const spec::PortSpec& port = spec::kPorts[
                    static_cast<std::size_t>(moduleSpec.firstPort) + static_cast<std::size_t>(inputPorts[static_cast<std::size_t>(pi)])];
                inputs[pi].activeChannels = 1;
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const int step = (block * 4 + sub) * static_cast<int>(kSubBlockSize) + static_cast<int>(i);
                    float value = 0.35f * std::sin(0.05f * static_cast<float>(step) + 0.6f * static_cast<float>(pi));
                    if (port.type == spec::PortType::trig)
                        value = (i < 4) ? 1.0f : 0.0f;
                    inputs[pi].data[0][i] = value;
                }
            }

            ProcessContext ctx{};
            ctx.sampleRate = 48000.0;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            module->process(ctx, inputs, outputs);

            for (int oi = 0; oi < outputCount; ++oi)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    if (!std::isfinite(outputs[static_cast<std::size_t>(oi)].data[0][i]))
                        throw std::runtime_error(std::string("non-finite output from ") + name);
                }
            }
        }
    }
}

void testWave5And7ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::sample_and_hold,
        spec::ModuleId::analog_overdrive,
        spec::ModuleId::low_pass_gate,
        spec::ModuleId::svf_moffatt_12db,
        spec::ModuleId::morph_osc_3340,
        spec::ModuleId::bbd_delay_mn3207,
        spec::ModuleId::pan_cv,
        spec::ModuleId::rand_cv,
        spec::ModuleId::stomp_drive,
        spec::ModuleId::edrum_kick,
        spec::ModuleId::macro_osc,
    };
    const char* const names[] = {
        "sample_and_hold", "analog_overdrive", "low_pass_gate", "svf_moffatt_12db",
        "morph_osc_3340", "bbd_delay_mn3207", "pan_cv", "rand_cv", "stomp_drive",
        "edrum_kick", "macro_osc",
    };
    constexpr std::size_t moduleCount = 11;

    for (std::size_t m = 0; m < moduleCount; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave236ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::noise_sh,
        spec::ModuleId::attenuverter,
        spec::ModuleId::slew_glide,
        spec::ModuleId::quantizer,
        spec::ModuleId::env_follower,
        spec::ModuleId::midi_monitor,
        spec::ModuleId::juno_vcf,
        spec::ModuleId::tb303_vcf,
        spec::ModuleId::ms20_vcf,
        spec::ModuleId::env_analog,
        spec::ModuleId::lfo_analog,
        spec::ModuleId::minmg_vco,
        spec::ModuleId::math_ops,
        spec::ModuleId::comparator_logic,
        spec::ModuleId::clock_divider,
        spec::ModuleId::step_seq_16,
        spec::ModuleId::crossfader,
        spec::ModuleId::rectifier,
    };
    const char* const names[] = {
        "noise_sh", "attenuverter", "slew_glide", "quantizer", "env_follower", "midi_monitor",
        "juno_vcf", "tb303_vcf", "ms20_vcf", "env_analog", "lfo_analog", "minmg_vco",
        "math_ops", "comparator_logic", "clock_divider", "step_seq_16", "crossfader", "rectifier",
    };
    constexpr std::size_t moduleCount = 18;

    for (std::size_t m = 0; m < moduleCount; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testRemainingModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::adsr,
        spec::ModuleId::audio_in,
        spec::ModuleId::audio_out,
        spec::ModuleId::chorus,
        spec::ModuleId::clock_sync,
        spec::ModuleId::drift_hub,
        spec::ModuleId::fair_comp,
        spec::ModuleId::freq_shifter,
        spec::ModuleId::lfo,
        spec::ModuleId::midi_cv,
        spec::ModuleId::mixer,
        spec::ModuleId::ms2000_ensemble,
        spec::ModuleId::brds_saw,
        spec::ModuleId::convolution,
        spec::ModuleId::drj_multi_lfo,
        spec::ModuleId::midi_out,
        spec::ModuleId::tiar_selfpm,
        spec::ModuleId::wavetable_osc,
        spec::ModuleId::nimbus_granular,
        spec::ModuleId::phaser4,
        spec::ModuleId::resonator,
        spec::ModuleId::reverb_fdn,
        spec::ModuleId::ring_mod,
        spec::ModuleId::shimmer_delay,
        spec::ModuleId::solina_ensemble,
        spec::ModuleId::vca,
        spec::ModuleId::vcf,
        spec::ModuleId::vco,
        spec::ModuleId::vocoder,
        spec::ModuleId::vu_scope,
        spec::ModuleId::wave_shaper,
        spec::ModuleId::wavefolder,
        spec::ModuleId::mux_4,
        spec::ModuleId::signal_conv,
    };
    const char* const names[] = {
        "adsr", "audio_in", "audio_out", "chorus", "clock_sync", "drift_hub",
        "fair_comp", "freq_shifter", "lfo", "midi_cv", "mixer", "ms2000_ensemble",
        "brds_saw", "convolution", "drj_multi_lfo", "midi_out", "tiar_selfpm", "wavetable_osc",
        "nimbus_granular", "phaser4", "resonator", "reverb_fdn", "ring_mod",
        "shimmer_delay", "solina_ensemble", "vca", "vcf", "vco", "vocoder",
        "vu_scope", "wave_shaper", "wavefolder", "mux_4", "signal_conv",
    };
    constexpr std::size_t moduleCount = 34;

    for (std::size_t m = 0; m < moduleCount; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

} // namespace

void testMidiPortChannelRouting()
{
    ModularSession session;
    session.prepare(48000.0, 64);

    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {1, spec::ModuleId::midi_cv},
        {2, spec::ModuleId::midi_cv},
        {10, spec::ModuleId::audio_out},
        {11, spec::ModuleId::audio_out},
    };
    const std::vector<GraphWireSpec> wires{
        {1, 1, 10, 0, false},
        {1, 1, 10, 1, false},
        {2, 1, 11, 0, false},
        {2, 1, 11, 1, false},
    };
    const std::uint64_t portA = hashPortId("hw-port-a");
    const std::uint64_t portB = hashPortId("hw-port-b");
    const std::vector<MidiRouteSpec> midiRoutes{
        {1, portA, 1},
        {2, portB, 2},
    };
    const std::vector<AudioBusPairSpec> audioBuses{
        {10, 0, 1},
        {11, 2, 3},
    };
    check(session.applyGraph(modules, wires, {}, 0, 0, midiRoutes, audioBuses), "midi routing graph must build");

    std::array<std::array<float, 32>, 4> buffers{};
    std::array<const float*, 4> inputs{};
    std::array<float*, 4> outputs{buffers[0].data(), buffers[1].data(), buffers[2].data(), buffers[3].data()};
    auto process = [&]()
    {
        for (auto& buffer : buffers) buffer.fill(0.0f);
        session.beginAudioCallback();
        session.processBlock(inputs.data(), 0, outputs.data(), 4, 32);
        session.endAudioCallback();
    };

    session.dispatchRealtimeNoteOn(60, 0.8f, portA, 1);
    process();
    check(buffers[0][8] > 0.5f && buffers[1][8] > 0.5f, "route A must open only the first midi_cv gate");
    check(std::abs(buffers[2][8]) < 0.01f && std::abs(buffers[3][8]) < 0.01f, "route A must not trigger the second midi_cv");

    session.dispatchRealtimeNoteOn(72, 0.8f, portB, 2);
    process();
    check(buffers[0][8] > 0.5f && buffers[1][8] > 0.5f, "first route must remain open after independent note");
    check(buffers[2][8] > 0.5f && buffers[3][8] > 0.5f, "route B must open the second midi_cv gate");

    session.dispatchRealtimeNoteOff(60, portA, 1);
    process();
    // El DC blocker convierte el cierre de un gate constante en un pequeno transitorio.
    check(std::abs(buffers[0][8]) < 0.06f && std::abs(buffers[1][8]) < 0.06f, "note off on route A must close only its gate");
    check(buffers[2][8] > 0.5f && buffers[3][8] > 0.5f, "note off on route A must leave route B untouched");

    session.dispatchRealtimeAllNotesOff();
    process();
    check(std::abs(buffers[2][8]) < 0.06f && std::abs(buffers[3][8]) < 0.06f, "all notes off must close the remaining gate");

    // Compatibilidad: un evento sin puerto/canal sigue llegando a ambos midi_cv.
    session.dispatchRealtimeNoteOn(64, 0.8f);
    process();
    check(buffers[0][8] > 0.5f && buffers[2][8] > 0.5f, "wildcard note must reach every routed midi_cv");
}

void testAudioBusPairRouting()
{
    ModularSession session;
    session.prepare(48000.0, 64);

    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {5, spec::ModuleId::audio_in},
        {6, spec::ModuleId::audio_in},
        {10, spec::ModuleId::audio_out},
        {11, spec::ModuleId::audio_out},
    };
    const std::vector<GraphWireSpec> wires{
        {5, 0, 10, 0, false},
        {5, 1, 10, 1, false},
        {6, 0, 11, 0, false},
        {6, 1, 11, 1, false},
    };
    const std::vector<AudioBusPairSpec> audioBuses{
        {5, 0, 1},
        {6, 2, 3},
        {10, 0, 1},
        {11, 2, 3},
    };
    check(session.applyGraph(modules, wires, {}, 0, 0, {}, audioBuses), "audio bus routing graph must build");

    std::array<std::array<float, 32>, 4> inBuffers{};
    inBuffers[0].fill(0.1f);
    inBuffers[1].fill(0.2f);
    inBuffers[2].fill(0.3f);
    inBuffers[3].fill(0.4f);
    std::array<std::array<float, 32>, 4> outBuffers{};
    std::array<const float*, 4> inputs{inBuffers[0].data(), inBuffers[1].data(), inBuffers[2].data(), inBuffers[3].data()};
    std::array<float*, 4> outputs{outBuffers[0].data(), outBuffers[1].data(), outBuffers[2].data(), outBuffers[3].data()};

    session.beginAudioCallback();
    session.processBlock(inputs.data(), 4, outputs.data(), 4, 32);
    session.endAudioCallback();

    check(std::abs(outBuffers[0][8] - 0.08f) < 0.005f, "audio_out 0 must write channel 0 from audio_in bus [0,1]");
    check(std::abs(outBuffers[1][8] - 0.16f) < 0.005f, "audio_out 0 must write channel 1 from audio_in bus [0,1]");
    check(std::abs(outBuffers[2][8] - 0.24f) < 0.005f, "audio_out 1 must write channel 2 from audio_in bus [2,3]");
    check(std::abs(outBuffers[3][8] - 0.32f) < 0.005f, "audio_out 1 must write channel 3 from audio_in bus [2,3]");
}

void testWavetableOscModule()
{
    WavetableOscModule osc;
    osc.prepare(48000.0, 64);
    osc.setParam(spec::ParamId::wavetable_osc_coarse, 0.0f);
    osc.setParam(spec::ParamId::wavetable_osc_bank, 2.0f);
    osc.setParam(spec::ParamId::wavetable_osc_timbre, 1.0f);

    PortBus inputs[3]{};
    PortBus outputs[1]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) inputs[0].data[0][i] = 0.0f;
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    osc.process(ctx, inputs, outputs);

    float sawPeak = 0.0f;
    for (std::size_t i = 0; i < kSubBlockSize; ++i)
    {
        check(std::isfinite(outputs[0].data[0][i]), "wavetable output must be finite");
        sawPeak = std::max(sawPeak, std::abs(outputs[0].data[0][i]));
    }
    check(sawPeak > 0.1f, "wavetable saw bank must produce audio");

    osc.setParam(spec::ParamId::wavetable_osc_bank, 0.0f);
    osc.reset();
    osc.process(ctx, inputs, outputs);
    constexpr float c4Hz = 261.625565f;
    check(std::abs(outputs[0].data[0][1] - std::sin(6.2831853f * c4Hz / 48000.0f)) < 0.01f,
          "wavetable sine bank must follow the expected fundamental");
}

void testTiarSelfPmModule()
{
    TiarSelfPmModule osc;
    osc.prepare(48000.0, 64);
    osc.setParam(spec::ParamId::tiar_selfpm_coarse, 0.0f);
    osc.setParam(spec::ParamId::tiar_selfpm_fb_amt, 0.0f);

    PortBus inputs[2]{};
    PortBus outputs[1]{};
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    osc.process(ctx, inputs, outputs);
    const float clean = outputs[0].data[0][7];

    osc.reset();
    osc.setParam(spec::ParamId::tiar_selfpm_fb_amt, 0.9f);
    osc.process(ctx, inputs, outputs);
    const float modulated = outputs[0].data[0][7];
    check(std::isfinite(modulated), "self PM output must be finite");
    check(std::abs(modulated - clean) > 0.01f, "self PM feedback must alter the waveform");
}

void testDrjMultiLfoModule()
{
    DrjMultiLfoModule lfo;
    lfo.prepare(48000.0, 64);
    lfo.setParam(spec::ParamId::drj_multi_lfo_rate, 1.0f);

    PortBus inputs[2]{};
    PortBus outputs[1]{};
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    for (int shape = 0; shape < 5; ++shape)
    {
        lfo.setParam(spec::ParamId::drj_multi_lfo_shape, static_cast<float>(shape));
        lfo.process(ctx, inputs, outputs);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = outputs[0].data[0][i];
            check(std::isfinite(value), "multi LFO output must be finite");
            check(std::abs(value) <= 1.001f, "multi LFO output must stay normalized");
        }
    }

    lfo.setParam(spec::ParamId::drj_multi_lfo_shape, 3.0f);
    inputs[0].data[0][0] = 1.0f;
    lfo.process(ctx, inputs, outputs);
    check(outputs[0].data[0][1] > 0.9f, "multi LFO reset must restart the pulse high");
}

void testMidiOutRouting()
{
    ModularSession session;
    session.prepare(48000.0, 64);
    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {1, spec::ModuleId::midi_cv},
        {2, spec::ModuleId::midi_out},
    };
    const std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false},
        {1, 1, 2, 1, false},
        {1, 3, 2, 2, false},
        {1, 4, 2, 3, false},
    };
    const std::uint64_t outputPort = hashPortId("midi-din-1");
    const std::vector<MidiRouteSpec> midiOutRoutes{{2, outputPort, 3}};
    check(session.applyGraph(modules, wires, {}, 0, 0, {}, {}, midiOutRoutes), "midi_out graph must build");

    std::array<std::array<float, 32>, 2> buffers{};
    std::array<float*, 2> outputs{buffers[0].data(), buffers[1].data()};
    session.dispatchRealtimeNoteOn(60, 0.75f);
    session.processBlock(nullptr, 0, outputs.data(), 2, 32);

    std::array<MidiEvent, 16> events{};
    std::size_t count = session.drainMidiOut(events.data(), events.size());
    check(count > 0, "midi_out must emit at least one event");
    bool foundOn = false;
    for (std::size_t i = 0; i < count; ++i)
    {
        if (events[i].kind == MidiEvent::Kind::noteOn)
        {
            foundOn = true;
            check(events[i].note == 60, "midi_out note must match V/Oct 0");
            check(events[i].channel == 3, "midi_out route channel must win over the parameter");
            check(events[i].portHash == outputPort, "midi_out event must carry its route port hash");
        }
    }
    check(foundOn, "midi_out must emit note on when the gate rises");

    session.dispatchRealtimeNoteOff(60);
    session.processBlock(nullptr, 0, outputs.data(), 2, 32);
    count = session.drainMidiOut(events.data(), events.size());
    bool foundOff = false;
    for (std::size_t i = 0; i < count; ++i)
        foundOff = foundOff || events[i].kind == MidiEvent::Kind::noteOff;
    check(foundOff, "midi_out must emit note off when the gate falls");
}

void testMidiOutDoesNotEchoHostInput()
{
    ModularSession session;
    session.prepare(48000.0, 64);
    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{{1, spec::ModuleId::midi_cv}};
    check(session.applyGraph(modules, {}, {}, 0, 0, {}, {}, {}), "no-echo graph must build");

    std::array<std::array<float, 32>, 2> buffers{};
    std::array<float*, 2> outputs{buffers[0].data(), buffers[1].data()};
    session.dispatchRealtimeNoteOn(64, 0.8f);
    session.processBlock(nullptr, 0, outputs.data(), 2, 32);

    std::array<MidiEvent, 16> events{};
    check(session.drainMidiOut(events.data(), events.size()) == 0,
          "host MIDI must not leak to the output without a midi_out module");
}

void testWave10ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::chorus_d,
        spec::ModuleId::pitch_shifter,
        spec::ModuleId::spectral_delay,
        spec::ModuleId::pattern_freeze,
        spec::ModuleId::midas_eq,
        spec::ModuleId::bitrazer_vcf,
    };
    const char* const names[] = {
        "chorus_d", "pitch_shifter", "spectral_delay", "pattern_freeze", "midas_eq", "bitrazer_vcf",
    };

    for (std::size_t m = 0; m < 6; ++m)
    {
        auto module = createWave1Module(ids[m]);
        check(module != nullptr, names[m]);
        module->prepare(48000.0, 64);
        module->reset();
        const spec::ModuleSpec& moduleSpec = spec::moduleSpec(ids[m]);
        int outputCount = 0;
        for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
            if (spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p].direction == spec::PortDirection::out)
                ++outputCount;
        check(outputCount > 0, names[m]);

        float energy = 0.0f;
        for (int block = 0; block < 8; ++block)
        {
            PortBus inputs[8]{};
            PortBus outputs[8]{};
            for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
            {
                const spec::PortSpec& port = spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p];
                if (port.direction != spec::PortDirection::in) continue;
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float t = static_cast<float>(block * kSubBlockSize + i);
                    inputs[p].data[0][i] = port.type == spec::PortType::audio
                        ? 0.4f * std::sin(0.07f * t)
                        : (port.type == spec::PortType::gate || port.type == spec::PortType::trig ? 1.0f : 0.25f);
                }
            }
            ProcessContext ctx{};
            ctx.sampleRate = 48000.0;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            module->process(ctx, inputs, outputs);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = outputs[0].data[0][i];
                check(std::isfinite(value), names[m]);
                energy += value * value;
            }
        }
        check(energy > 1e-6f, names[m]);
    }
}

void testWave12ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::noise_gate,
        spec::ModuleId::cabinet_dist,
        spec::ModuleId::ducking_delay,
        spec::ModuleId::env_4l4t,
        spec::ModuleId::master_limiter,
    };
    const char* const names[] = {
        "noise_gate", "cabinet_dist", "ducking_delay", "env_4l4t", "master_limiter",
    };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        check(module != nullptr, names[m]);
        module->prepare(48000.0, 64);
        module->reset();
        const spec::ModuleSpec& moduleSpec = spec::moduleSpec(ids[m]);
        float energy = 0.0f;
        for (int block = 0; block < 64; ++block)
        {
            PortBus inputs[8]{};
            PortBus outputs[8]{};
            for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
            {
                const spec::PortSpec& port = spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p];
                if (port.direction != spec::PortDirection::in) continue;
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float t = static_cast<float>(block * kSubBlockSize + i);
                    inputs[p].data[0][i] = port.type == spec::PortType::audio
                        ? 0.4f * std::sin(0.07f * t)
                        : (port.type == spec::PortType::gate || port.type == spec::PortType::trig ? 1.0f : 0.25f);
                }
            }
            ProcessContext ctx{};
            ctx.sampleRate = 48000.0;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            module->process(ctx, inputs, outputs);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = outputs[0].data[0][i];
                check(std::isfinite(value), names[m]);
                energy += value * value;
            }
        }
        check(energy > 1e-6f, names[m]);
    }
}

void testWave13ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::decim_delay,
        spec::ModuleId::enhancer,
        spec::ModuleId::combulator,
    };
    const char* const names[] = { "decim_delay", "enhancer", "combulator" };

    for (std::size_t m = 0; m < 3; ++m)
    {
        auto module = createWave1Module(ids[m]);
        check(module != nullptr, names[m]);
        module->prepare(48000.0, 64);
        module->reset();
        const spec::ModuleSpec& moduleSpec = spec::moduleSpec(ids[m]);
        float energy = 0.0f;
        for (int block = 0; block < 64; ++block)
        {
            PortBus inputs[8]{};
            PortBus outputs[8]{};
            for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
            {
                const spec::PortSpec& port = spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p];
                if (port.direction != spec::PortDirection::in) continue;
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float t = static_cast<float>(block * kSubBlockSize + i);
                    inputs[p].data[0][i] = 0.4f * std::sin(0.07f * t);
                }
            }
            ProcessContext ctx{};
            ctx.sampleRate = 48000.0;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            module->process(ctx, inputs, outputs);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = outputs[0].data[0][i];
                check(std::isfinite(value), names[m]);
                energy += value * value;
            }
        }
        check(energy > 1e-6f, names[m]);
    }
}

void testWave11ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::sample_player,
        spec::ModuleId::tape_delay,
        spec::ModuleId::flanger,
        spec::ModuleId::rotary_speaker,
        spec::ModuleId::auto_pan,
    };
    const char* const names[] = {
        "sample_player", "tape_delay", "flanger", "rotary_speaker", "auto_pan",
    };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        check(module != nullptr, names[m]);
        module->prepare(48000.0, 64);
        module->reset();
        const spec::ModuleSpec& moduleSpec = spec::moduleSpec(ids[m]);
        float energy = 0.0f;
        for (int block = 0; block < 64; ++block)
        {
            PortBus inputs[8]{};
            PortBus outputs[8]{};
            for (std::uint16_t p = 0; p < moduleSpec.portCount; ++p)
            {
                const spec::PortSpec& port = spec::kPorts[static_cast<std::size_t>(moduleSpec.firstPort) + p];
                if (port.direction != spec::PortDirection::in) continue;
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float t = static_cast<float>(block * kSubBlockSize + i);
                    inputs[p].data[0][i] = port.type == spec::PortType::audio
                        ? 0.4f * std::sin(0.07f * t)
                        : (port.type == spec::PortType::gate || port.type == spec::PortType::trig ? 1.0f : 0.25f);
                }
            }
            ProcessContext ctx{};
            ctx.sampleRate = 48000.0;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            module->process(ctx, inputs, outputs);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = outputs[0].data[0][i];
                check(std::isfinite(value), names[m]);
                energy += value * value;
            }
        }
        check(energy > 1e-6f, names[m]);
    }
}

void testWave14ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::vox_osc, "vox_osc");
    checkModuleRuntimeFinite(spec::ModuleId::dwgs_osc, "dwgs_osc");
    checkModuleRuntimeFinite(spec::ModuleId::cz_env8, "cz_env8");
    checkModuleRuntimeFinite(spec::ModuleId::mod_seq_16, "mod_seq_16");
}

void testWave14DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.bpm = 120.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Vox: la afinacion a 0 V equivale a Do central y debe sonar.
    auto vox = createWave1Module(spec::ModuleId::vox_osc);
    check(vox != nullptr, "vox_osc adapter must exist");
    vox->prepare(48000.0, 64);
    vox->setParam(spec::ParamId::vox_osc_vowel, 0.0f);
    PortBus voxIn[3]{};
    PortBus voxOut[1]{};
    float voxEnergy = 0.0f;
    for (int block = 0; block < 32; ++block)
    {
        vox->process(ctx, voxIn, voxOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = voxOut[0].data[0][i];
            check(std::isfinite(value), "vox_osc output must be finite");
            voxEnergy += value * value;
        }
    }
    check(voxEnergy > 1e-4f, "vox_osc must produce audio at 0 V");

    // DWGS: cada onda del banco debe dar una forma distinta.
    auto dwgs = createWave1Module(spec::ModuleId::dwgs_osc);
    check(dwgs != nullptr, "dwgs_osc adapter must exist");
    dwgs->prepare(48000.0, 64);
    PortBus dwgsIn[2]{};
    PortBus dwgsOut[1]{};
    dwgs->setParam(spec::ParamId::dwgs_osc_wave, 0.0f);
    dwgs->process(ctx, dwgsIn, dwgsOut);
    const float sineSample = dwgsOut[0].data[0][5];
    dwgs->reset();
    dwgs->setParam(spec::ParamId::dwgs_osc_wave, 15.0f);
    dwgs->process(ctx, dwgsIn, dwgsOut);
    const float otherSample = dwgsOut[0].data[0][5];
    check(std::isfinite(sineSample) && std::isfinite(otherSample), "dwgs_osc output must be finite");
    check(std::abs(sineSample - otherSample) > 1e-4f, "dwgs_osc wave change must alter the waveform");

    // CZ: la compuerta dispara el ataque y al soltarla la envolvente cae.
    auto env = createWave1Module(spec::ModuleId::cz_env8);
    check(env != nullptr, "cz_env8 adapter must exist");
    env->prepare(48000.0, 64);
    PortBus envIn[2]{};
    PortBus envOut[1]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) envIn[0].data[0][i] = 1.0f;
    float peak = 0.0f;
    for (int block = 0; block < 32; ++block)
    {
        env->process(ctx, envIn, envOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i) peak = std::max(peak, envOut[0].data[0][i]);
    }
    check(peak > 0.1f, "cz_env8 must ramp up while the gate is high");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) envIn[0].data[0][i] = 0.0f;
    for (int block = 0; block < 160; ++block) env->process(ctx, envIn, envOut);
    check(envOut[0].data[0][kSubBlockSize - 1] < peak * 0.2f, "cz_env8 must fall after the gate closes");

    // Mod seq: la modulacion avanza con el tempo y respeta los pasos.
    auto seq = createWave1Module(spec::ModuleId::mod_seq_16);
    check(seq != nullptr, "mod_seq_16 adapter must exist");
    seq->prepare(48000.0, 64);
    ctx.bpm = 300.0;
    seq->setParam(spec::ParamId::mod_seq_16_rate, 0.0f);
    seq->setParam(spec::ParamId::mod_seq_16_step1, 0.0f);
    seq->setParam(spec::ParamId::mod_seq_16_step2, 1.0f);
    PortBus seqIn[1]{};
    PortBus seqOut[1]{};
    std::array<float, 64> values{};
    for (int block = 0; block < 64; ++block)
    {
        seq->process(ctx, seqIn, seqOut);
        values[static_cast<std::size_t>(block)] = seqOut[0].data[0][0];
        check(std::isfinite(values[static_cast<std::size_t>(block)]), "mod_seq_16 output must be finite");
    }
    const bool moved = std::abs(values[0] - values[63]) > 1e-4f;
    check(moved, "mod_seq_16 must progress through its steps");
}

void testWave15ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::supersaw, "supersaw");
    checkModuleRuntimeFinite(spec::ModuleId::quad_sine, "quad_sine");
    checkModuleRuntimeFinite(spec::ModuleId::schmitt_trigger, "schmitt_trigger");
    checkModuleRuntimeFinite(spec::ModuleId::multimode_svf, "multimode_svf");
    checkModuleRuntimeFinite(spec::ModuleId::sync_saw, "sync_saw");
}

void testWave15DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Supersaw: suena, y el detune cambia la forma de onda resultante.
    auto super = createWave1Module(spec::ModuleId::supersaw);
    check(super != nullptr, "supersaw adapter must exist");
    super->prepare(48000.0, 64);
    super->setParam(spec::ParamId::supersaw_pitch, 0.0f);
    PortBus superIn[2]{};
    PortBus superOut[1]{};
    super->setParam(spec::ParamId::supersaw_detune, 0.0f);
    float superEnergy = 0.0f;
    for (int block = 0; block < 16; ++block)
    {
        super->process(ctx, superIn, superOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = superOut[0].data[0][i];
            check(std::isfinite(value), "supersaw output must be finite");
            superEnergy += value * value;
        }
    }
    check(superEnergy > 1e-4f, "supersaw must produce audio at 0 V");
    super->reset();
    super->setParam(spec::ParamId::supersaw_detune, 0.0f);
    super->process(ctx, superIn, superOut);
    const float unisonSample = superOut[0].data[0][8];
    super->reset();
    super->setParam(spec::ParamId::supersaw_detune, 0.9f);
    for (int block = 0; block < 8; ++block) super->process(ctx, superIn, superOut);
    const float detunedSample = superOut[0].data[0][8];
    check(std::isfinite(unisonSample) && std::isfinite(detunedSample), "supersaw detune output must be finite");
    check(std::abs(unisonSample - detunedSample) > 1e-4f, "supersaw detune must change the waveform");

    // Quad sine: las cuatro salidas se cancelan por parejas y mantienen amplitud.
    auto quad = createWave1Module(spec::ModuleId::quad_sine);
    check(quad != nullptr, "quad_sine adapter must exist");
    quad->prepare(48000.0, 64);
    PortBus quadIn[2]{};
    PortBus quadOut[4]{};
    quad->process(ctx, quadIn, quadOut);
    for (std::size_t i = 0; i < kSubBlockSize; ++i)
    {
        const float phase0 = quadOut[0].data[0][i];
        const float phase90 = quadOut[1].data[0][i];
        const float phase180 = quadOut[2].data[0][i];
        const float phase270 = quadOut[3].data[0][i];
        check(std::isfinite(phase0) && std::isfinite(phase90), "quad_sine output must be finite");
        check(std::abs(phase0 + phase180) < 1e-3f, "quad_sine 0 and 180 must cancel");
        check(std::abs(phase90 + phase270) < 1e-3f, "quad_sine 90 and 270 must cancel");
        check(std::abs(phase0 * phase0 + phase90 * phase90 - 1.0f) < 5e-3f, "quad_sine must keep unit circle");
    }

    // Schmitt: la histeresis evita que una entrada dentro de la banda cambie el estado.
    auto schmitt = createWave1Module(spec::ModuleId::schmitt_trigger);
    check(schmitt != nullptr, "schmitt_trigger adapter must exist");
    schmitt->prepare(48000.0, 64);
    schmitt->setParam(spec::ParamId::schmitt_trigger_hysteresis, 0.4f);
    PortBus schmittIn[1]{};
    PortBus schmittOut[1]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) schmittIn[0].data[0][i] = 0.5f;
    schmitt->process(ctx, schmittIn, schmittOut);
    check(schmittOut[0].data[0][kSubBlockSize - 1] > 0.5f, "schmitt_trigger must open above the band");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) schmittIn[0].data[0][i] = 0.1f;
    schmitt->process(ctx, schmittIn, schmittOut);
    check(schmittOut[0].data[0][kSubBlockSize - 1] > 0.5f, "schmitt_trigger must hold inside the band");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) schmittIn[0].data[0][i] = -0.5f;
    schmitt->process(ctx, schmittIn, schmittOut);
    check(schmittOut[0].data[0][kSubBlockSize - 1] < -0.5f, "schmitt_trigger must close below the band");

    // SVF: con continua a la entrada el paso bajo sube y el paso alto se queda abajo.
    auto svf = createWave1Module(spec::ModuleId::multimode_svf);
    check(svf != nullptr, "multimode_svf adapter must exist");
    svf->prepare(48000.0, 64);
    svf->setParam(spec::ParamId::multimode_svf_cutoff, 0.2f);
    svf->setParam(spec::ParamId::multimode_svf_resonance, 0.0f);
    PortBus svfIn[3]{};
    PortBus svfOut[3]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) svfIn[0].data[0][i] = 1.0f;
    for (int block = 0; block < 64; ++block) svf->process(ctx, svfIn, svfOut);
    const float lp = svfOut[0].data[0][kSubBlockSize - 1];
    const float bp = svfOut[1].data[0][kSubBlockSize - 1];
    const float hp = svfOut[2].data[0][kSubBlockSize - 1];
    check(std::isfinite(lp) && std::isfinite(bp) && std::isfinite(hp), "multimode_svf output must be finite");
    check(lp > 0.9f, "multimode_svf low-pass must pass DC");
    check(std::abs(hp) < 0.1f, "multimode_svf high-pass must reject DC");

    // Sync saw: un flanco de subida en SYNC reinicia la fase de la sierra.
    auto syncSaw = createWave1Module(spec::ModuleId::sync_saw);
    check(syncSaw != nullptr, "sync_saw adapter must exist");
    syncSaw->prepare(48000.0, 64);
    syncSaw->setParam(spec::ParamId::sync_saw_pitch, 0.0f);
    PortBus syncIn[2]{};
    PortBus syncOut[1]{};
    for (int block = 0; block < 8; ++block) syncSaw->process(ctx, syncIn, syncOut);
    const float freeRunSample = syncOut[0].data[0][4];
    for (std::size_t i = 0; i < kSubBlockSize; ++i) syncIn[1].data[0][i] = (i == 4) ? 1.0f : 0.0f;
    syncSaw->process(ctx, syncIn, syncOut);
    const float syncedSample = syncOut[0].data[0][4];
    check(std::isfinite(freeRunSample) && std::isfinite(syncedSample), "sync_saw output must be finite");
    check(std::abs(freeRunSample) > 0.05f, "sync_saw must run freely without sync");
    check(std::abs(syncedSample) < 0.01f, "sync_saw must restart its phase on a rising edge");
}

void testWave16ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::notch_filter, "notch_filter");
    checkModuleRuntimeFinite(spec::ModuleId::pink_noise, "pink_noise");
    checkModuleRuntimeFinite(spec::ModuleId::lfsr_burst, "lfsr_burst");
    checkModuleRuntimeFinite(spec::ModuleId::gate_delay, "gate_delay");
    checkModuleRuntimeFinite(spec::ModuleId::sine_harmonics, "sine_harmonics");
}

void testWave16DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Notch: con la muesca centrada en el tono la salida cae; desplazada, pasa.
    const auto notchRms = [&](float semitones) {
        auto module = createWave1Module(spec::ModuleId::notch_filter);
        check(module != nullptr, "notch_filter adapter must exist");
        module->prepare(48000.0, 64);
        module->setParam(spec::ParamId::notch_filter_pitch, semitones);
        module->setParam(spec::ParamId::notch_filter_reso, 0.5f);
        PortBus in[1]{};
        PortBus out[1]{};
        double energy = 0.0;
        int counted = 0;
        for (int block = 0; block < 48; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const double t = static_cast<double>(block * static_cast<int>(kSubBlockSize) + static_cast<int>(i)) / 48000.0;
                in[0].data[0][i] = static_cast<float>(0.5 * std::sin(6.283185307179586476 * 261.625565 * t));
            }
            module->process(ctx, in, out);
            if (block < 32) continue;
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "notch_filter output must be finite");
                energy += static_cast<double>(value) * static_cast<double>(value);
                ++counted;
            }
        }
        return static_cast<float>(std::sqrt(energy / static_cast<double>(counted)));
    };
    const float centred = notchRms(0.0f);
    const float passed = notchRms(12.0f);
    check(passed > 0.1f, "notch_filter must pass the tone when detuned");
    check(centred < passed * 0.5f, "notch_filter must attenuate the tuned tone");

    // Ruido rosa: energia constante, sin picos fuera de rango.
    auto pink = createWave1Module(spec::ModuleId::pink_noise);
    check(pink != nullptr, "pink_noise adapter must exist");
    pink->prepare(48000.0, 64);
    PortBus pinkIn[1]{};
    PortBus pinkOut[1]{};
    float pinkPeak = 0.0f;
    double pinkEnergy = 0.0;
    for (int block = 0; block < 32; ++block)
    {
        pink->process(ctx, pinkIn, pinkOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = pinkOut[0].data[0][i];
            check(std::isfinite(value), "pink_noise output must be finite");
            check(value <= 1.0f && value >= -1.0f, "pink_noise output must stay inside range");
            pinkPeak = (value < 0.0f ? -value : value) > pinkPeak ? (value < 0.0f ? -value : value) : pinkPeak;
            pinkEnergy += static_cast<double>(value) * static_cast<double>(value);
        }
    }
    check(pinkPeak > 0.05f, "pink_noise must produce noise");
    check(pinkEnergy > 1.0, "pink_noise must keep energy over time");

    // Rafaga LFSR: muda sin disparo, arranca con flanco y se apaga en 255 muestras.
    auto burst = createWave1Module(spec::ModuleId::lfsr_burst);
    check(burst != nullptr, "lfsr_burst adapter must exist");
    burst->prepare(48000.0, 64);
    PortBus burstIn[1]{};
    PortBus burstOut[1]{};
    burst->process(ctx, burstIn, burstOut);
    int idlePulses = 0;
    for (std::size_t i = 0; i < kSubBlockSize; ++i) if (burstOut[0].data[0][i] > 0.5f) ++idlePulses;
    check(idlePulses == 0, "lfsr_burst must stay silent without trigger");
    burstIn[0].data[0][0] = 1.0f;
    burst->process(ctx, burstIn, burstOut);
    int firedPulses = 0;
    for (std::size_t i = 0; i < kSubBlockSize; ++i) if (burstOut[0].data[0][i] > 0.5f) ++firedPulses;
    check(firedPulses > 2, "lfsr_burst must fire a burst on a rising edge");
    burstIn[0].data[0][0] = 0.0f;
    for (int block = 0; block < 24; ++block) burst->process(ctx, burstIn, burstOut);
    int tailPulses = 0;
    for (std::size_t i = 0; i < kSubBlockSize; ++i) if (burstOut[0].data[0][i] > 0.5f) ++tailPulses;
    check(tailPulses == 0, "lfsr_burst must stop after 255 samples");

    // Retardo de puerta: espera el tiempo pedido y suelta un pulso con su duracion.
    auto gate = createWave1Module(spec::ModuleId::gate_delay);
    check(gate != nullptr, "gate_delay adapter must exist");
    gate->prepare(48000.0, 64);
    gate->setParam(spec::ParamId::gate_delay_delay, 1.0f);
    gate->setParam(spec::ParamId::gate_delay_length, 5.0f);
    PortBus gateIn[3]{};
    PortBus gateOut[1]{};
    std::array<float, 512> trace{};
    for (int block = 0; block < 32; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) gateIn[0].data[0][i] = 0.0f;
        if (block == 0) gateIn[0].data[0][0] = 1.0f;
        gate->process(ctx, gateIn, gateOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = gateOut[0].data[0][i];
            check(std::isfinite(value), "gate_delay output must be finite");
            trace[static_cast<std::size_t>(block) * kSubBlockSize + i] = value;
        }
    }
    check(trace[20] < 0.5f, "gate_delay must wait before releasing the pulse");
    check(trace[100] > 0.5f, "gate_delay must release the pulse after the delay");
    check(trace[400] < 0.5f, "gate_delay must close the pulse after its length");

    // Armonicos: el nivel del parcial manda en la amplitud y en la frecuencia.
    const auto harmonicsPeak = [&](spec::ParamId levelParam, int& crossings) {
        auto osc = createWave1Module(spec::ModuleId::sine_harmonics);
        check(osc != nullptr, "sine_harmonics adapter must exist");
        osc->prepare(48000.0, 64);
        osc->setParam(levelParam, 0.5f);
        PortBus in[9]{};
        PortBus out[1]{};
        float peak = 0.0f;
        float previous = 0.0f;
        bool started = false;
        crossings = 0;
        for (int block = 0; block < 96; ++block)
        {
            osc->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "sine_harmonics output must be finite");
                if (block < 8) { previous = value; continue; }
                const float magnitude = value < 0.0f ? -value : value;
                if (magnitude > peak) peak = magnitude;
                if (started && ((previous <= 0.0f && value > 0.0f) || (previous >= 0.0f && value < 0.0f))) ++crossings;
                previous = value;
                started = true;
            }
        }
        return peak;
    };
    int fundCrossings = 0;
    int subCrossings = 0;
    const float fundPeak = harmonicsPeak(spec::ParamId::sine_harmonics_fund, fundCrossings);
    const float subPeak = harmonicsPeak(spec::ParamId::sine_harmonics_sub, subCrossings);
    check(fundPeak > 0.35f, "sine_harmonics fundamental must sound");
    check(subPeak > 0.35f, "sine_harmonics sub octave must sound");
    check(fundCrossings > subCrossings, "sine_harmonics sub octave must run half as fast as the fundamental");
}

void testWave17ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::lfsr_seq, "lfsr_seq");
    checkModuleRuntimeFinite(spec::ModuleId::mixer_8, "mixer_8");
    checkModuleRuntimeFinite(spec::ModuleId::demux_8, "demux_8");
    checkModuleRuntimeFinite(spec::ModuleId::graphic_eq, "graphic_eq");
    checkModuleRuntimeFinite(spec::ModuleId::allpass_section, "allpass_section");
}

void testWave17DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Paso aleatorio: cada disparo cambia el bit de salida y el reset vuelve al inicio.
    auto seq = createWave1Module(spec::ModuleId::lfsr_seq);
    check(seq != nullptr, "lfsr_seq adapter must exist");
    seq->prepare(48000.0, 64);
    PortBus seqIn[4]{};
    PortBus seqOut[1]{};
    int changes = 0;
    bool previousHigh = true;
    for (int block = 0; block < 96; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) seqIn[0].data[0][i] = 0.0f;
        seqIn[0].data[0][0] = (block % 2 == 0) ? 1.0f : 0.0f;
        seq->process(ctx, seqIn, seqOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = seqOut[0].data[0][i];
            check(std::isfinite(value), "lfsr_seq output must be finite");
            const bool high = value > 0.5f;
            if (block > 2 && high != previousHigh) ++changes;
            previousHigh = high;
        }
    }
    check(changes > 3, "lfsr_seq must vary its bit with the triggers");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) seqIn[1].data[0][i] = 1.0f;
    seq->process(ctx, seqIn, seqOut);
    check(seqOut[0].data[0][kSubBlockSize - 1] > 0.5f, "lfsr_seq reset must restart on the first step");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) seqIn[1].data[0][i] = 0.0f;

    // Mezclador 8:1: ganancia a cero silencia y ganancia unitaria deja pasar la senal.
    auto mix = createWave1Module(spec::ModuleId::mixer_8);
    check(mix != nullptr, "mixer_8 adapter must exist");
    mix->prepare(48000.0, 64);
    PortBus mixIn[9]{};
    PortBus mixOut[1]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) mixIn[1].data[0][i] = 0.5f;
    const spec::ParamId mixGains[8] = {
        spec::ParamId::mixer_8_gain_1, spec::ParamId::mixer_8_gain_2, spec::ParamId::mixer_8_gain_3,
        spec::ParamId::mixer_8_gain_4, spec::ParamId::mixer_8_gain_5, spec::ParamId::mixer_8_gain_6,
        spec::ParamId::mixer_8_gain_7, spec::ParamId::mixer_8_gain_8,
    };
    for (const auto param : mixGains) mix->setParam(param, 0.0f);
    mix->process(ctx, mixIn, mixOut);
    float mixPeak = 0.0f;
    for (std::size_t i = 0; i < kSubBlockSize; ++i) mixPeak = std::max(mixPeak, std::abs(mixOut[0].data[0][i]));
    check(mixPeak < 1.0e-6f, "mixer_8 must be silent with every gain at zero");
    mix->setParam(spec::ParamId::mixer_8_gain_1, 1.0f);
    mix->process(ctx, mixIn, mixOut);
    check(std::abs(mixOut[0].data[0][kSubBlockSize / 2] - 0.5f) < 1.0e-4f, "mixer_8 must pass channel 1 at unity gain");

    // Distribuidor: el outlet elegido lleva la fuente y los demas su alternativa.
    auto demux = createWave1Module(spec::ModuleId::demux_8);
    check(demux != nullptr, "demux_8 adapter must exist");
    demux->prepare(48000.0, 64);
    demux->setParam(spec::ParamId::demux_8_rise, 1.0f);
    demux->setParam(spec::ParamId::demux_8_fall, 1.0f);
    PortBus demuxIn[10]{};
    PortBus demuxOut[8]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i)
    {
        demuxIn[0].data[0][i] = 0.5f;
        for (std::uint16_t d = 1; d < 9; ++d) demuxIn[d].data[0][i] = -0.25f;
        demuxIn[9].data[0][i] = 0.25f;
    }
    for (int block = 0; block < 64; ++block) demux->process(ctx, demuxIn, demuxOut);
    const float routed = demuxOut[2].data[0][kSubBlockSize / 2];
    const float fallback = demuxOut[0].data[0][kSubBlockSize / 2];
    check(std::abs(routed - 0.5f) < 0.01f, "demux_8 must route the input to the selected outlet");
    check(std::abs(fallback + 0.25f) < 0.01f, "demux_8 must keep the defaults on the other outlets");

    // Ecualizador grafico: subir los graves engorda un tono grave.
    const auto eqRms = [&](float lowDb) {
        auto eq = createWave1Module(spec::ModuleId::graphic_eq);
        check(eq != nullptr, "graphic_eq adapter must exist");
        eq->prepare(48000.0, 64);
        eq->setParam(spec::ParamId::graphic_eq_low, lowDb);
        PortBus in[1]{};
        PortBus out[1]{};
        double energy = 0.0;
        int counted = 0;
        for (int block = 0; block < 48; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const double t = static_cast<double>(block * static_cast<int>(kSubBlockSize) + static_cast<int>(i)) / 48000.0;
                in[0].data[0][i] = static_cast<float>(0.5 * std::sin(6.283185307179586476 * 60.0 * t));
            }
            eq->process(ctx, in, out);
            if (block < 24) continue;
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "graphic_eq output must be finite");
                energy += static_cast<double>(value) * static_cast<double>(value);
                ++counted;
            }
        }
        return static_cast<float>(std::sqrt(energy / static_cast<double>(counted)));
    };
    const float flat = eqRms(0.0f);
    const float boosted = eqRms(9.0f);
    check(boosted > flat * 1.5f, "graphic_eq low band must lift a 60 Hz tone");

    // Allpass: sin realimentacion es un retardo puro; con ganancia repite el eco.
    auto allpass = createWave1Module(spec::ModuleId::allpass_section);
    check(allpass != nullptr, "allpass_section adapter must exist");
    allpass->prepare(48000.0, 64);
    allpass->setParam(spec::ParamId::allpass_section_g, 0.0f);
    allpass->setParam(spec::ParamId::allpass_section_delay, 5.0f);
    PortBus apIn[1]{};
    PortBus apOut[1]{};
    std::array<float, 2048> trace{};
    for (int block = 0; block < 32; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) apIn[0].data[0][i] = 0.0f;
        if (block == 0) apIn[0].data[0][0] = 1.0f;
        allpass->process(ctx, apIn, apOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const std::size_t index = static_cast<std::size_t>(block) * kSubBlockSize + i;
            if (index >= trace.size()) break;
            check(std::isfinite(apOut[0].data[0][i]), "allpass_section output must be finite");
            trace[index] = apOut[0].data[0][i];
        }
    }
    const std::size_t delaySamples = static_cast<std::size_t>(0.005 * 48000.0);
    check(std::abs(trace[0]) < 1.0e-5f, "allpass_section with zero gain must not pass the dry input");
    check(trace[delaySamples] > 0.9f, "allpass_section must repeat the impulse after its delay");

    // Dos voces: la celda es mono, la salida se replica y las voces no se contaminan.
    auto monoAllpass = createWave1Module(spec::ModuleId::allpass_section);
    check(monoAllpass != nullptr, "allpass_section mono adapter must exist");
    monoAllpass->prepare(48000.0, 64);
    monoAllpass->setParam(spec::ParamId::allpass_section_g, 0.0f);
    monoAllpass->setParam(spec::ParamId::allpass_section_delay, 5.0f);
    PortBus polyIn[1]{};
    PortBus polyOut[1]{};
    polyIn[0].activeChannels = 2;
    std::array<float, 1024> voiceZero{};
    std::array<float, 1024> voiceOne{};
    for (int block = 0; block < 16; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            polyIn[0].data[0][i] = 0.0f;
            polyIn[0].data[1][i] = 0.0f;
        }
        if (block == 0) polyIn[0].data[0][0] = 1.0f;
        if (block == 0) polyIn[0].data[1][1] = -0.75f;
        monoAllpass->process(ctx, polyIn, polyOut);
        check(polyOut[0].activeChannels == 2, "allpass_section must keep every output voice");
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const std::size_t index = static_cast<std::size_t>(block) * kSubBlockSize + i;
            if (index >= voiceZero.size()) break;
            voiceZero[index] = polyOut[0].data[0][i];
            voiceOne[index] = polyOut[0].data[1][i];
        }
    }
    check(std::equal(voiceZero.begin(), voiceZero.end(), voiceOne.begin()),
          "allpass_section must replicate the mono output to every voice");
    int hits = 0;
    std::size_t hitIndex = 0;
    for (std::size_t i = 0; i < voiceZero.size(); ++i)
    {
        if (std::abs(voiceZero[i]) > 0.05f)
        {
            ++hits;
            hitIndex = i;
        }
    }
    check(hits == 1 && hitIndex == delaySamples,
          "allpass_section must ignore the other voices instead of mixing their state");
}

void testWave18ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::slew_limiter, "slew_limiter");
    checkModuleRuntimeFinite(spec::ModuleId::burst_gate, "burst_gate");
    checkModuleRuntimeFinite(spec::ModuleId::step_counter, "step_counter");
    checkModuleRuntimeFinite(spec::ModuleId::gate_decoder, "gate_decoder");
    checkModuleRuntimeFinite(spec::ModuleId::delta, "delta");
}

void testWave18DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Limitador de pendiente: con el control alto la salida no alcanza el escalon.
    const auto slewAfterOneBlock = [&](float slew) {
        auto module = createWave1Module(spec::ModuleId::slew_limiter);
        check(module != nullptr, "slew_limiter adapter must exist");
        module->prepare(48000.0, 64);
        module->setParam(spec::ParamId::slew_limiter_slew, slew);
        PortBus in[1]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = 1.0f;
        float peak = 0.0f;
        for (int block = 0; block < 4; ++block)
        {
            module->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                check(std::isfinite(out[0].data[0][i]), "slew_limiter output must be finite");
                peak = std::max(peak, out[0].data[0][i]);
            }
        }
        return peak;
    };
    const float fastSlew = slewAfterOneBlock(0.0f);
    const float slowSlew = slewAfterOneBlock(1.0f);
    check(fastSlew > 0.9f, "slew_limiter must follow fast changes when the control is low");
    check(slowSlew < 0.01f, "slew_limiter must cap the slope when the control is high");

    // Rafaga de pulsos: el pulso alterna, la cuenta sube, la pausa la congela y el stop la reinicia.
    auto burst = createWave1Module(spec::ModuleId::burst_gate);
    check(burst != nullptr, "burst_gate adapter must exist");
    burst->prepare(48000.0, 64);
    PortBus burstIn[3]{};
    PortBus burstOut[2]{};
    std::array<float, 32> pulses{};
    std::array<float, 32> counts{};
    for (int block = 0; block < 24; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            burstIn[0].data[0][i] = block == 0 ? ((i == 0) ? 1.0f : 0.0f) : 0.0f;
            burstIn[1].data[0][i] = block == 20 ? ((i == 0) ? 1.0f : 0.0f) : 0.0f;
            burstIn[2].data[0][i] = block >= 12 && block < 16 ? 1.0f : 0.0f;
        }
        burst->process(ctx, burstIn, burstOut);
        pulses[static_cast<std::size_t>(block)] = burstOut[0].data[0][0];
        counts[static_cast<std::size_t>(block)] = burstOut[1].data[0][kSubBlockSize - 1];
    }
    int pulseChanges = 0;
    for (int block = 1; block < 24; ++block)
        if ((pulses[static_cast<std::size_t>(block)] > 0.5f) != (pulses[static_cast<std::size_t>(block - 1)] > 0.5f)) ++pulseChanges;
    check(pulseChanges >= 6, "burst_gate must alternate its pulse while running");
    check(counts[11] > counts[1], "burst_gate must count pulses while running");
    check(counts[15] == counts[11], "burst_gate pause must freeze the counter");
    check(counts[23] < 0.5f && pulses[23] < 0.5f, "burst_gate stop must reset pulse and counter");

    // Contador: cuatro pasos, la cuenta vuelve a cero y suelta un pulso de acarreo.
    auto counter = createWave1Module(spec::ModuleId::step_counter);
    check(counter != nullptr, "step_counter adapter must exist");
    counter->prepare(48000.0, 64);
    counter->setParam(spec::ParamId::step_counter_maximum, 4.0f);
    PortBus counterIn[3]{};
    PortBus counterOut[2]{};
    std::array<float, 8> sequence{};
    int carries = 0;
    for (int block = 0; block < 8; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
            counterIn[0].data[0][i] = (block % 2 == 0) ? 1.0f : 0.0f;
        counter->process(ctx, counterIn, counterOut);
        sequence[static_cast<std::size_t>(block)] = counterOut[0].data[0][kSubBlockSize - 1];
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
            if (counterOut[1].data[0][i] > 0.5f) ++carries;
    }
    check(sequence[0] == 1.0f && sequence[1] == 1.0f, "step_counter must count the first pulse");
    check(sequence[2] == 2.0f && sequence[3] == 2.0f, "step_counter must keep counting");
    check(sequence[4] == 3.0f, "step_counter must reach the last step before wrapping");
    check(sequence[6] == 0.0f && sequence[7] == 0.0f, "step_counter must wrap back to zero");
    check(carries >= 1, "step_counter must fire a carry pulse when wrapping");

    // Decodificador: un indice enciende una sola compuerta de las ocho.
    auto decoder = createWave1Module(spec::ModuleId::gate_decoder);
    check(decoder != nullptr, "gate_decoder adapter must exist");
    decoder->prepare(48000.0, 64);
    PortBus decoderIn[1]{};
    PortBus decoderOut[9]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) decoderIn[0].data[0][i] = 0.3f;
    decoder->process(ctx, decoderIn, decoderOut);
    check(decoderOut[2].data[0][8] > 0.5f, "gate_decoder must open the gate that matches the index");
    for (std::uint16_t out = 0; out < 8; ++out)
        if (out != 2) check(decoderOut[out].data[0][8] < 0.5f, "gate_decoder must keep the other gates closed");
    for (std::size_t i = 0; i < kSubBlockSize; ++i) decoderIn[0].data[0][i] = 1.0f;
    decoder->process(ctx, decoderIn, decoderOut);
    check(decoderOut[7].data[0][8] > 0.5f, "gate_decoder must reach the last gate at full scale");

    // Delta: la pendiente de una rampa se vuelve un valor constante.
    auto delta = createWave1Module(spec::ModuleId::delta);
    check(delta != nullptr, "delta adapter must exist");
    delta->prepare(48000.0, 64);
    PortBus deltaIn[1]{};
    PortBus deltaOut[1]{};
    for (int block = 0; block < 4; ++block)
    {
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const std::size_t index = static_cast<std::size_t>(block) * kSubBlockSize + i;
            deltaIn[0].data[0][i] = static_cast<float>(index) * 0.01f;
        }
        delta->process(ctx, deltaIn, deltaOut);
        if (block == 0) continue;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            check(std::isfinite(deltaOut[0].data[0][i]), "delta output must be finite");
            check(std::abs(deltaOut[0].data[0][i] - 0.01f) < 1.0e-4f, "delta must output the ramp slope");
        }
    }
}

void testWave19ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::tri_vco, "tri_vco");
    checkModuleRuntimeFinite(spec::ModuleId::sync_square, "sync_square");
    checkModuleRuntimeFinite(spec::ModuleId::loop_env, "loop_env");
    checkModuleRuntimeFinite(spec::ModuleId::noise_gauss, "noise_gauss");
    checkModuleRuntimeFinite(spec::ModuleId::lfo_sine, "lfo_sine");
}

void testWave19DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    constexpr int kBlocks = 300; // 4800 muestras = 0,1 s

    // Oscilador triangular: sigue la nota y no sale del rango bipolar.
    auto tri = createWave1Module(spec::ModuleId::tri_vco);
    check(tri != nullptr, "tri_vco adapter must exist");
    tri->prepare(48000.0, 64);
    tri->setParam(spec::ParamId::tri_vco_pitch, 0.0f);
    PortBus triIn[1]{};
    PortBus triOut[1]{};
    int triCrossings = 0;
    float triPrevious = 0.0f;
    double triEnergy = 0.0;
    for (int block = 0; block < kBlocks; ++block)
    {
        tri->process(ctx, triIn, triOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = triOut[0].data[0][i];
            check(std::isfinite(value), "tri_vco output must be finite");
            check(value >= -1.0f && value <= 1.0f, "tri_vco output must stay bipolar");
            if ((value > 0.0f) != (triPrevious > 0.0f) && block > 1) ++triCrossings;
            triPrevious = value;
            triEnergy += static_cast<double>(value) * value;
        }
    }
    check(triEnergy / (kBlocks * kSubBlockSize) > 0.05, "tri_vco must produce signal energy");
    check(triCrossings > 42 && triCrossings < 62, "tri_vco must oscillate at the played note");

    // Cuadrada con sincronia: sin SYNC mantiene la nota, con SYNC se acelera.
    const auto countSquareCrossings = [&](bool withSync) {
        auto module = createWave1Module(spec::ModuleId::sync_square);
        check(module != nullptr, "sync_square adapter must exist");
        module->prepare(48000.0, 64);
        module->setParam(spec::ParamId::sync_square_pitch, 0.0f);
        PortBus in[2]{};
        PortBus out[1]{};
        int crossings = 0;
        float previous = 1.0f;
        int counter = 0;
        for (int block = 0; block < kBlocks; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                // 1 kHz de sincronia: un pulso cada 48 muestras.
                in[1].data[0][i] = withSync ? ((counter++ % 48) < 24 ? 1.0f : 0.0f) : 0.0f;
            }
            module->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "sync_square output must be finite");
                if ((value > 0.0f) != (previous > 0.0f)) ++crossings;
                previous = value;
            }
        }
        return crossings;
    };
    const int plainSquare = countSquareCrossings(false);
    const int syncedSquare = countSquareCrossings(true);
    check(plainSquare > 42 && plainSquare < 62, "sync_square must oscillate at the played note without sync");
    check(syncedSquare > plainSquare + 20, "sync_square must restart its phase on every SYNC edge");

    // Envolvente con bucle: ataca, cae al sostenimiento y repite mientras LOOP este arriba.
    auto env = createWave1Module(spec::ModuleId::loop_env);
    check(env != nullptr, "loop_env adapter must exist");
    env->prepare(48000.0, 64);
    env->setParam(spec::ParamId::loop_env_attack, 0.005f);
    env->setParam(spec::ParamId::loop_env_decay, 0.05f);
    env->setParam(spec::ParamId::loop_env_sustain, 0.5f);
    env->setParam(spec::ParamId::loop_env_release, 0.02f);
    PortBus envIn[2]{};
    PortBus envOut[1]{};
    int peaks = 0;
    bool wasHigh = false;
    float lastValue = 0.0f;
    constexpr int kGateBlocks = 6000; // 2 s con la puerta arriba
    for (int block = 0; block < kGateBlocks + 300; ++block)
    {
        const bool gate = block < kGateBlocks;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            envIn[0].data[0][i] = gate ? 1.0f : 0.0f;
            envIn[1].data[0][i] = 1.0f;
        }
        env->process(ctx, envIn, envOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = envOut[0].data[0][i];
            check(std::isfinite(value), "loop_env output must be finite");
            check(value >= 0.0f && value <= 1.0f, "loop_env must stay unipolar");
            const bool high = value > 0.9f;
            if (high && !wasHigh) ++peaks;
            wasHigh = high;
            lastValue = value;
        }
    }
    check(peaks >= 3, "loop_env must retrigger while LOOP is high");
    check(lastValue < 0.01f, "loop_env must fall back to zero when the gate drops");

    // Ruido gaussiano: centrado, con campana y sin picos fuera de rango.
    auto noise = createWave1Module(spec::ModuleId::noise_gauss);
    check(noise != nullptr, "noise_gauss adapter must exist");
    noise->prepare(48000.0, 64);
    PortBus noiseOut[1]{};
    double noiseSum = 0.0;
    double noiseSquare = 0.0;
    int noiseCount = 0;
    for (int block = 0; block < kBlocks; ++block)
    {
        noise->process(ctx, nullptr, noiseOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = noiseOut[0].data[0][i];
            check(std::isfinite(value), "noise_gauss output must be finite");
            check(value >= -1.0f && value <= 1.0f, "noise_gauss must stay in range");
            noiseSum += value;
            noiseSquare += static_cast<double>(value) * value;
            ++noiseCount;
        }
    }
    const double noiseMean = noiseSum / noiseCount;
    const double noiseRms = std::sqrt(noiseSquare / noiseCount);
    check(std::abs(noiseMean) < 0.05, "noise_gauss must be centred around zero");
    check(noiseRms > 0.1 && noiseRms < 0.35, "noise_gauss must keep a gaussian-like level");

    // LFO seno: arranca en cero, sube y respeta el reinicio de fase.
    auto lfo = createWave1Module(spec::ModuleId::lfo_sine);
    check(lfo != nullptr, "lfo_sine adapter must exist");
    lfo->prepare(48000.0, 64);
    lfo->setParam(spec::ParamId::lfo_sine_rate, 1.0f);
    PortBus lfoIn[3]{};
    PortBus lfoOut[1]{};
    float firstLfo = 0.0f;
    float peakLfo = 0.0f;
    for (int block = 0; block < 300; ++block)
    {
        lfo->process(ctx, lfoIn, lfoOut);
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            const float value = lfoOut[0].data[0][i];
            check(std::isfinite(value), "lfo_sine output must be finite");
            if (block == 0 && i == 0) firstLfo = value;
            peakLfo = std::max(peakLfo, value);
        }
    }
    check(std::abs(firstLfo) < 0.05f, "lfo_sine must start at phase zero");
    check(peakLfo > 0.5f, "lfo_sine must climb through the first quarter of the cycle");

    // Reinicio con fase 0,25: la salida salta al maximo de la senoide.
    PortBus resetIn[3]{};
    PortBus resetOut[1]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i)
    {
        resetIn[2].data[0][i] = 0.25f;
        resetIn[1].data[0][i] = (i == 0) ? 1.0f : 0.0f;
    }
    lfo->process(ctx, resetIn, resetOut);
    check(std::abs(resetOut[0].data[0][4] - 1.0f) < 0.05f, "lfo_sine must restart at the phase inlet value");
}

void testWave20ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::gate_and, "gate_and");
    checkModuleRuntimeFinite(spec::ModuleId::gate_xor, "gate_xor");
    checkModuleRuntimeFinite(spec::ModuleId::toggle_ff, "toggle_ff");
    checkModuleRuntimeFinite(spec::ModuleId::impulse, "impulse");
    checkModuleRuntimeFinite(spec::ModuleId::env_ad, "env_ad");
    checkModuleRuntimeFinite(spec::ModuleId::env_line2, "env_line2");
    checkModuleRuntimeFinite(spec::ModuleId::supersquare, "supersquare");
    checkModuleRuntimeFinite(spec::ModuleId::bitcrusher, "bitcrusher");
    checkModuleRuntimeFinite(spec::ModuleId::mux8, "mux8");
    checkModuleRuntimeFinite(spec::ModuleId::stereo_lp, "stereo_lp");
}

void testWave20DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    constexpr int kBlocks = 300; // 4800 muestras = 0,1 s

    // Puertas logicas: AND exige las dos entradas, XOR solo una.
    {
        auto gateAnd = createWave1Module(spec::ModuleId::gate_and);
        check(gateAnd != nullptr, "gate_and adapter must exist");
        gateAnd->prepare(48000.0, 64);
        PortBus in[2]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            in[0].data[0][i] = 1.0f;
            in[1].data[0][i] = (i % 2 == 0) ? 1.0f : 0.0f;
        }
        gateAnd->process(ctx, in, out);
        check(out[0].data[0][0] > 0.5f, "gate_and must open with both inputs high");
        check(out[0].data[0][1] < 0.5f, "gate_and must close when only one input is high");

        auto gateXor = createWave1Module(spec::ModuleId::gate_xor);
        check(gateXor != nullptr, "gate_xor adapter must exist");
        gateXor->prepare(48000.0, 64);
        PortBus xout[1]{};
        gateXor->process(ctx, in, xout);
        check(xout[0].data[0][0] < 0.5f, "gate_xor must close with both inputs high");
        check(xout[0].data[0][1] > 0.5f, "gate_xor must open with a single input high");
    }

    // Flip-flop: conmuta con TRIG y obedece a SET y RESET.
    {
        auto flip = createWave1Module(spec::ModuleId::toggle_ff);
        check(flip != nullptr, "toggle_ff adapter must exist");
        flip->prepare(48000.0, 64);
        PortBus in[3]{};
        PortBus out[1]{};
        const auto runBlock = [&](float trig, float set, float reset) {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                in[0].data[0][i] = trig;
                in[1].data[0][i] = set;
                in[2].data[0][i] = reset;
            }
            flip->process(ctx, in, out);
            return out[0].data[0][kSubBlockSize - 1];
        };
        check(runBlock(0.0f, 0.0f, 0.0f) < 0.5f, "toggle_ff must start low");
        check(runBlock(1.0f, 0.0f, 0.0f) > 0.5f, "toggle_ff must toggle on the first trigger");
        check(runBlock(0.0f, 0.0f, 0.0f) > 0.5f, "toggle_ff must hold its state");
        check(runBlock(1.0f, 0.0f, 0.0f) < 0.5f, "toggle_ff must toggle back on the next trigger");
        check(runBlock(0.0f, 1.0f, 0.0f) > 0.5f, "toggle_ff SET must force high");
        check(runBlock(0.0f, 0.0f, 1.0f) < 0.5f, "toggle_ff RESET must force low");
    }

    // Impulso: un unico sample alto por cada flanco de subida.
    {
        auto impulse = createWave1Module(spec::ModuleId::impulse);
        check(impulse != nullptr, "impulse adapter must exist");
        impulse->prepare(48000.0, 64);
        PortBus in[1]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = (i < 8) ? 1.0f : 0.0f;
        impulse->process(ctx, in, out);
        int highs = 0;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            check(std::isfinite(out[0].data[0][i]), "impulse output must be finite");
            if (out[0].data[0][i] > 0.5f) ++highs;
        }
        check(highs == 1, "impulse must emit exactly one sample per trigger edge");
        check(out[0].data[0][0] > 0.5f, "impulse must fire on the first sample of the edge");
    }

    // Envolvente AD: sube al maximo y se apaga sola sin esperar a la puerta.
    {
        auto env = createWave1Module(spec::ModuleId::env_ad);
        check(env != nullptr, "env_ad adapter must exist");
        env->prepare(48000.0, 64);
        env->setParam(spec::ParamId::env_ad_attack, 0.005f);
        env->setParam(spec::ParamId::env_ad_decay, 0.05f);
        PortBus in[1]{};
        PortBus out[1]{};
        float peak = 0.0f;
        float last = 0.0f;
        constexpr int kEnvBlocks = 900; // 0,3 s: la caida exponencial llega a cero
        for (int block = 0; block < kEnvBlocks; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                in[0].data[0][i] = (block == 0 && i < 2) ? 1.0f : 0.0f;
            env->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "env_ad output must be finite");
                check(value >= 0.0f && value <= 1.0f, "env_ad must stay unipolar");
                peak = std::max(peak, value);
                last = value;
            }
        }
        check(peak > 0.9f, "env_ad must reach the top of the attack");
        check(last < 0.02f, "env_ad must decay to zero after the trigger");
    }

    // Funcion de dos tramos: pasa por el nivel intermedio y termina en el final.
    {
        auto line = createWave1Module(spec::ModuleId::env_line2);
        check(line != nullptr, "env_line2 adapter must exist");
        line->prepare(48000.0, 64);
        line->setParam(spec::ParamId::env_line2_level0, 0.0f);
        line->setParam(spec::ParamId::env_line2_time_a, 0.02f);
        line->setParam(spec::ParamId::env_line2_level1, 1.0f);
        line->setParam(spec::ParamId::env_line2_time_b, 0.02f);
        line->setParam(spec::ParamId::env_line2_level2, 0.25f);
        PortBus in[1]{};
        PortBus out[2]{};
        float peak = 0.0f;
        float lastEnv = 0.0f;
        float lastPhase = 0.0f;
        for (int block = 0; block < kBlocks; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                in[0].data[0][i] = (block == 0 && i < 2) ? 1.0f : 0.0f;
            line->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "env_line2 output must be finite");
                check(value >= 0.0f && value <= 1.0f, "env_line2 must stay unipolar");
                peak = std::max(peak, value);
                lastEnv = value;
                lastPhase = out[1].data[0][i];
            }
        }
        check(peak > 0.9f, "env_line2 must reach the middle level");
        check(std::abs(lastEnv - 0.25f) < 0.02f, "env_line2 must settle on the end level");
        check(lastPhase > 0.99f, "env_line2 phase must complete the cycle");
    }

    // Cuadradas apiladas: suenan, siguen la nota y no se salen del rango.
    {
        const auto crossingsAt = [&](float pitch) {
            auto osc = createWave1Module(spec::ModuleId::supersquare);
            check(osc != nullptr, "supersquare adapter must exist");
            osc->prepare(48000.0, 64);
            osc->setParam(spec::ParamId::supersquare_pitch, pitch);
            PortBus in[1]{};
            PortBus out[1]{};
            int crossings = 0;
            float previous = 0.0f;
            for (int block = 0; block < kBlocks; ++block)
            {
                osc->process(ctx, in, out);
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float value = out[0].data[0][i];
                    check(std::isfinite(value), "supersquare output must be finite");
                    check(value >= -1.0f && value <= 1.0f, "supersquare must stay bipolar");
                    if ((value > 0.0f) != (previous > 0.0f) && block > 1) ++crossings;
                    previous = value;
                }
            }
            return crossings;
        };
        const int low = crossingsAt(0.0f);
        const int high = crossingsAt(12.0f);
        check(low > 40, "supersquare must oscillate at the played note");
        check(std::abs(high - 2 * low) <= low / 2, "supersquare must follow an octave up");
    }

    // Downsampler: la salida solo cambia cada ocho muestras.
    {
        auto crusher = createWave1Module(spec::ModuleId::bitcrusher);
        check(crusher != nullptr, "bitcrusher adapter must exist");
        crusher->prepare(48000.0, 64);
        PortBus in[2]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            in[0].data[0][i] = static_cast<float>(i) / static_cast<float>(kSubBlockSize);
            in[1].data[0][i] = 0.0f;
        }
        crusher->process(ctx, in, out);
        int steps = 0;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            check(std::isfinite(out[0].data[0][i]), "bitcrusher output must be finite");
            if (i == 0 || out[0].data[0][i] != out[0].data[0][i - 1]) ++steps;
        }
        check(steps == 2, "bitcrusher must hold the sample every eight steps");
    }

    // Mux 8:1: SELECT elige la entrada.
    {
        auto mux = createWave1Module(spec::ModuleId::mux8);
        check(mux != nullptr, "mux8 adapter must exist");
        mux->prepare(48000.0, 64);
        PortBus in[9]{};
        PortBus out[1]{};
        for (std::uint16_t port = 0; port < 8; ++port)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                in[port].data[0][i] = 0.1f * static_cast<float>(port);
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[8].data[0][i] = 0.01f;
        mux->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.0f) < 0.001f, "mux8 must start on the first input");
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[8].data[0][i] = 0.55f;
        mux->process(ctx, in, out);
        check(std::abs(out[0].data[0][4] - 0.4f) < 0.001f, "mux8 must follow SELECT");
    }

    // Paso bajo estereo: deja pasar los graves y corta los agudos, canal a canal.
    {
        auto filter = createWave1Module(spec::ModuleId::stereo_lp);
        check(filter != nullptr, "stereo_lp adapter must exist");
        filter->prepare(48000.0, 64);
        filter->setParam(spec::ParamId::stereo_lp_cutoff, 0.0f);
        filter->setParam(spec::ParamId::stereo_lp_resonance, 0.2f);
        const auto rmsAt = [&](float hz) {
            PortBus in[2]{};
            PortBus out[2]{};
            int sample = 0;
            double left = 0.0;
            double right = 0.0;
            for (int block = 0; block < kBlocks; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i, ++sample)
                {
                    in[0].data[0][i] = std::sin(6.2831853f * hz * static_cast<float>(sample) / 48000.0f);
                    in[1].data[0][i] = 0.0f;
                }
                filter->process(ctx, in, out);
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    check(std::isfinite(out[0].data[0][i]) && std::isfinite(out[1].data[0][i]), "stereo_lp output must be finite");
                    left += static_cast<double>(out[0].data[0][i]) * out[0].data[0][i];
                    right += static_cast<double>(out[1].data[0][i]) * out[1].data[0][i];
                }
            }
            const double count = static_cast<double>(kBlocks * kSubBlockSize);
            check(std::sqrt(right / count) < 0.001, "stereo_lp must keep both channels independent");
            return std::sqrt(left / count);
        };
        check(rmsAt(100.0f) > 0.5, "stereo_lp must pass low frequencies");
        check(rmsAt(8000.0f) < rmsAt(100.0f) * 0.5, "stereo_lp must cut high frequencies");
    }
}

void testWave21ModulesRuntimeFinite()
{
    checkModuleRuntimeFinite(spec::ModuleId::bandpass, "bandpass");
    checkModuleRuntimeFinite(spec::ModuleId::highpass, "highpass");
    checkModuleRuntimeFinite(spec::ModuleId::para_eq, "para_eq");
    checkModuleRuntimeFinite(spec::ModuleId::phasor, "phasor");
    checkModuleRuntimeFinite(spec::ModuleId::env_ahd, "env_ahd");
    checkModuleRuntimeFinite(spec::ModuleId::gate_or, "gate_or");
    checkModuleRuntimeFinite(spec::ModuleId::cv_scenes, "cv_scenes");
    checkModuleRuntimeFinite(spec::ModuleId::window_shape, "window_shape");
    checkModuleRuntimeFinite(spec::ModuleId::pm_sine, "pm_sine");
    checkModuleRuntimeFinite(spec::ModuleId::note_to_hz, "note_to_hz");
}

void testWave21DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    constexpr int kBlocks = 300; // 4800 muestras = 0,1 s

    // Paso banda: deja pasar la banda del corte y rechaza lo que queda lejos.
    {
        auto filter = createWave1Module(spec::ModuleId::bandpass);
        check(filter != nullptr, "bandpass adapter must exist");
        filter->prepare(48000.0, 64);
        const auto rmsAt = [&](float pitch, float hz) {
            filter->reset();
            filter->setParam(spec::ParamId::bandpass_pitch, pitch);
            filter->setParam(spec::ParamId::bandpass_reso, 0.3f);
            PortBus in[3]{};
            PortBus out[1]{};
            int sample = 0;
            double sum = 0.0;
            double count = 0.0;
            for (int block = 0; block < kBlocks; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i, ++sample)
                    in[0].data[0][i] = std::sin(6.2831853f * hz * static_cast<float>(sample) / 48000.0f);
                filter->process(ctx, in, out);
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float value = out[0].data[0][i];
                    check(std::isfinite(value), "bandpass output must be finite");
                    if (block > 40)
                    {
                        sum += static_cast<double>(value) * value;
                        count += 1.0;
                    }
                }
            }
            return std::sqrt(sum / count);
        };
        // El corte vive en 1 kHz con pitch 0: la banda pasa y dos octavas abajo no.
        const double atCut = rmsAt(0.0f, 1000.0f);
        const double farBelow = rmsAt(0.0f, 100.0f);
        check(atCut > 0.4, "bandpass must pass the band around the cutoff");
        check(farBelow < atCut * 0.3, "bandpass must reject bands far from the cutoff");
    }

    // Paso alto: corta los graves y abre cuando el corte baja por debajo.
    {
        auto filter = createWave1Module(spec::ModuleId::highpass);
        check(filter != nullptr, "highpass adapter must exist");
        filter->prepare(48000.0, 64);
        const auto rmsAt = [&](float pitch, float hz) {
            filter->reset();
            filter->setParam(spec::ParamId::highpass_pitch, pitch);
            filter->setParam(spec::ParamId::highpass_reso, 0.2f);
            PortBus in[3]{};
            PortBus out[1]{};
            int sample = 0;
            double sum = 0.0;
            double count = 0.0;
            for (int block = 0; block < kBlocks; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i, ++sample)
                    in[0].data[0][i] = std::sin(6.2831853f * hz * static_cast<float>(sample) / 48000.0f);
                filter->process(ctx, in, out);
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float value = out[0].data[0][i];
                    check(std::isfinite(value), "highpass output must be finite");
                    if (block > 40)
                    {
                        sum += static_cast<double>(value) * value;
                        count += 1.0;
                    }
                }
            }
            return std::sqrt(sum / count);
        };
        // Con el corte en 250 Hz (pitch -24) pasan los 400 Hz; con el corte en 1 kHz no.
        const double open = rmsAt(-24.0f, 400.0f);
        const double shut = rmsAt(0.0f, 400.0f);
        check(open > 0.4, "highpass must pass what sits above the cutoff");
        check(shut < open * 0.3, "highpass must cut what sits below the cutoff");
    }

    // Ecualizador parametrico: realza la banda y el interruptor devuelve la senal seca.
    {
        auto eq = createWave1Module(spec::ModuleId::para_eq);
        check(eq != nullptr, "para_eq adapter must exist");
        eq->prepare(48000.0, 64);
        const auto rmsAt = [&](float gain) {
            eq->reset();
            eq->setParam(spec::ParamId::para_eq_pitch, 0.0f);
            eq->setParam(spec::ParamId::para_eq_reso, 0.3f);
            eq->setParam(spec::ParamId::para_eq_on, 1.0f);
            eq->setParam(spec::ParamId::para_eq_gain, gain);
            PortBus in[2]{};
            PortBus out[2]{};
            int sample = 0;
            double sum = 0.0;
            double count = 0.0;
            for (int block = 0; block < kBlocks; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i, ++sample)
                    in[0].data[0][i] = std::sin(6.2831853f * 1000.0f * static_cast<float>(sample) / 48000.0f);
                eq->process(ctx, in, out);
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    check(std::isfinite(out[0].data[0][i]) && std::isfinite(out[1].data[0][i]),
                          "para_eq output must be finite");
                    if (block > 40)
                    {
                        sum += static_cast<double>(out[0].data[0][i]) * out[0].data[0][i];
                        count += 1.0;
                    }
                }
            }
            return std::sqrt(sum / count);
        };
        const double flat = rmsAt(0.0f);
        const double boosted = rmsAt(1.0f);
        check(flat > 0.4, "para_eq must pass the band untouched at unity gain");
        check(boosted > flat * 1.5, "para_eq must boost when the gain rises");

        eq->setParam(spec::ParamId::para_eq_on, 0.0f);
        PortBus dryIn[2]{};
        PortBus dryOut[2]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            dryIn[0].data[0][i] = 0.5f;
            dryIn[1].data[0][i] = -0.25f;
        }
        eq->process(ctx, dryIn, dryOut);
        check(std::abs(dryOut[0].data[0][3] - 0.5f) < 0.001f, "para_eq must let the dry signal through when off");
        check(std::abs(dryOut[1].data[0][3] + 0.25f) < 0.001f, "para_eq must keep both channels when off");
    }

    // Phasor: la rampa avanza al ritmo de la nota y admite frecuencia extra por CV.
    {
        auto phasor = createWave1Module(spec::ModuleId::phasor);
        check(phasor != nullptr, "phasor adapter must exist");
        phasor->prepare(48000.0, 64);
        phasor->reset();
        phasor->setParam(spec::ParamId::phasor_pitch, 0.0f); // nota 60: 261,6 Hz
        PortBus in[2]{};
        PortBus out[1]{};
        phasor->process(ctx, in, out);
        // El objeto original suma el incremento antes de entregar la fase.
        const float expected = static_cast<float>(16.0 * 261.6256 / 48000.0);
        check(std::abs(out[0].data[0][15] - expected) < 0.002f, "phasor must advance at the played note");
        for (std::size_t i = 1; i < kSubBlockSize; ++i)
        {
            check(std::isfinite(out[0].data[0][i]), "phasor output must be finite");
            check(out[0].data[0][i] >= 0.0f && out[0].data[0][i] < 1.0f, "phasor must stay inside 0..1");
            check(out[0].data[0][i] > out[0].data[0][i - 1], "phasor must ramp upwards");
        }

        phasor->reset();
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[1].data[0][i] = 0.02f;
        phasor->process(ctx, in, out);
        const float expectedFast = static_cast<float>(16.0 * (261.6256 / 48000.0 + 0.02));
        check(std::abs(out[0].data[0][15] - expectedFast) < 0.002f, "phasor must add the frequency inlet");
    }

    // Envolvente AHD: sube con la puerta, se mantiene arriba y baja al soltarla.
    {
        auto env = createWave1Module(spec::ModuleId::env_ahd);
        check(env != nullptr, "env_ahd adapter must exist");
        env->prepare(48000.0, 64);
        env->setParam(spec::ParamId::env_ahd_attack, 0.01f);
        env->setParam(spec::ParamId::env_ahd_decay, 0.05f);
        PortBus in[3]{};
        PortBus out[1]{};
        const auto runBlocks = [&](float gate, int blocks) {
            for (int block = 0; block < blocks; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = gate;
                env->process(ctx, in, out);
            }
            return out[0].data[0][kSubBlockSize - 1];
        };
        const float rising = runBlocks(1.0f, 90); // 0,03 s, tres veces el ataque
        check(rising > 0.98f, "env_ahd must reach the top while the gate is high");
        const float held = runBlocks(1.0f, 90);
        check(held > 0.98f, "env_ahd must hold on top while the gate stays high");
        const float falling = runBlocks(0.0f, 300); // 0,1 s, dos veces la caida
        check(falling < 0.02f, "env_ahd must decay once the gate goes low");
    }

    // Puerta OR: abre con cualquiera de las dos entradas.
    {
        auto gate = createWave1Module(spec::ModuleId::gate_or);
        check(gate != nullptr, "gate_or adapter must exist");
        gate->prepare(48000.0, 64);
        PortBus in[2]{};
        PortBus out[1]{};
        const auto runBlock = [&](float a, float b) {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                in[0].data[0][i] = a;
                in[1].data[0][i] = b;
            }
            gate->process(ctx, in, out);
            return out[0].data[0][kSubBlockSize - 1];
        };
        check(runBlock(0.0f, 0.0f) < 0.5f, "gate_or must stay closed with both inputs low");
        check(runBlock(1.0f, 0.0f) > 0.5f, "gate_or must open with the first input high");
        check(runBlock(0.0f, 1.0f) > 0.5f, "gate_or must open with the second input high");
    }

    // Escenas de CV: SELECT elige uno de los ocho voltajes guardados.
    {
        auto scenes = createWave1Module(spec::ModuleId::cv_scenes);
        check(scenes != nullptr, "cv_scenes adapter must exist");
        scenes->prepare(48000.0, 64);
        scenes->setParam(spec::ParamId::cv_scenes_preset_1, 0.2f);
        scenes->setParam(spec::ParamId::cv_scenes_preset_2, 0.9f);
        PortBus in[1]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = 0.0f;
        scenes->process(ctx, in, out);
        check(std::abs(out[0].data[0][2] - 0.2f) < 0.001f, "cv_scenes must deliver the first scene at select 0");
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = 0.2f;
        scenes->process(ctx, in, out);
        check(std::abs(out[0].data[0][2] - 0.9f) < 0.001f, "cv_scenes must follow SELECT");
    }

    // Ventana: cero en los extremos de la fase y maximo en el centro.
    {
        auto window = createWave1Module(spec::ModuleId::window_shape);
        check(window != nullptr, "window_shape adapter must exist");
        window->prepare(48000.0, 64);
        PortBus in[1]{};
        PortBus out[1]{};
        in[0].data[0][0] = 0.0f;
        in[0].data[0][1] = 0.5f;
        in[0].data[0][2] = 1.0f;
        in[0].data[0][3] = 0.25f;
        window->process(ctx, in, out);
        check(std::abs(out[0].data[0][0]) < 0.001f, "window_shape must start at zero");
        check(std::abs(out[0].data[0][1] - 1.0f) < 0.001f, "window_shape must peak at half phase");
        check(std::abs(out[0].data[0][2]) < 0.001f, "window_shape must close at the end");
        check(std::abs(out[0].data[0][3] - 0.5f) < 0.001f, "window_shape must follow the raised cosine");
    }

    // Seno PM: la entrada de fase desplaza la lectura y la frecuencia mueve el ciclo.
    {
        auto sine = createWave1Module(spec::ModuleId::pm_sine);
        check(sine != nullptr, "pm_sine adapter must exist");
        sine->prepare(48000.0, 64);
        sine->setParam(spec::ParamId::pm_sine_freq, 0.0f);
        PortBus in[2]{};
        PortBus out[1]{};
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[1].data[0][i] = 0.25f;
        sine->process(ctx, in, out);
        check(out[0].data[0][0] > 0.99f, "pm_sine must read the phase offset without advancing");

        sine->reset();
        sine->setParam(spec::ParamId::pm_sine_freq, 0.01f);
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[1].data[0][i] = 0.0f;
        int crossings = 0;
        float previous = 0.0f;
        for (int block = 0; block < kBlocks; ++block)
        {
            sine->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "pm_sine output must be finite");
                check(value >= -1.0f && value <= 1.0f, "pm_sine must stay bipolar");
                if (block > 1 && (value > 0.0f) != (previous > 0.0f)) ++crossings;
                previous = value;
            }
        }
        check(crossings > 40, "pm_sine must oscillate at its frequency");
    }

    // Nota a frecuencia: cada octava dobla el valor entregado.
    {
        auto conv = createWave1Module(spec::ModuleId::note_to_hz);
        check(conv != nullptr, "note_to_hz adapter must exist");
        conv->prepare(48000.0, 64);
        PortBus in[1]{};
        PortBus out[1]{};
        conv->process(ctx, in, out);
        const float base = out[0].data[0][0];
        check(std::isfinite(base) && base > 0.0f, "note_to_hz must deliver a frequency at note zero");
        check(std::abs(base - static_cast<float>(261.6256 / 48000.0)) < 1e-5f, "note_to_hz must map C4 to its frequency");
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = 1.0f;
        conv->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - base * 2.0f) < 1e-5f, "note_to_hz must double one octave up");
    }
}

void testWave22ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::leaky_integrator,
        spec::ModuleId::cv_wrap,
        spec::ModuleId::pulse_timer,
        spec::ModuleId::allpass_cv,
        spec::ModuleId::polarizer,
        spec::ModuleId::pulse_stretch,
        spec::ModuleId::hd_env,
        spec::ModuleId::cv_accumulator,
    };
    const char* const names[] = { "leaky_integrator", "cv_wrap", "pulse_timer", "allpass_cv",
                                  "polarizer", "pulse_stretch", "hd_env", "cv_accumulator" };

    for (std::size_t m = 0; m < 8; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave22DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto setInput = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };

    // Integrador con fuga: acumula el pulso y luego se descarga despacio.
    {
        auto integrator = createWave1Module(spec::ModuleId::leaky_integrator);
        check(integrator != nullptr, "leaky_integrator adapter must exist");
        integrator->prepare(48000.0, 64);
        integrator->reset();
        PortBus in[1]{};
        PortBus out[1]{};
        setInput(in[0], 0.5f);
        integrator->process(ctx, in, out);
        const float peak = out[0].data[0][0];
        check(peak > 0.4f && peak <= 1.0f, "leaky_integrator must accumulate the input");
        setInput(in[0], 0.0f);
        integrator->process(ctx, in, out);
        const float leaked = out[0].data[0][0];
        check(leaked < peak && leaked > 0.4f, "leaky_integrator must leak slowly, not snap to zero");
    }

    // CV wrap: multiplica por 2^bits y se queda con la parte fraccionaria.
    {
        auto wrapper = createWave1Module(spec::ModuleId::cv_wrap);
        check(wrapper != nullptr, "cv_wrap adapter must exist");
        wrapper->prepare(48000.0, 64);
        wrapper->setParam(spec::ParamId::cv_wrap_bits, 2.0f);
        PortBus in[1]{};
        PortBus out[1]{};
        setInput(in[0], 0.3f);
        wrapper->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.2f) < 1e-4f, "cv_wrap must wrap 0.3 by 2^2 bits into 0.2");
        check(out[0].data[0][0] >= 0.0f && out[0].data[0][0] < 1.0f, "cv_wrap must stay inside 0..1");
    }

    // Temporizador: mide los bloques entre el disparo de inicio y el de fin.
    {
        auto timer = createWave1Module(spec::ModuleId::pulse_timer);
        check(timer != nullptr, "pulse_timer adapter must exist");
        timer->prepare(48000.0, 64);
        timer->reset();
        PortBus in[2]{};
        PortBus out[1]{};
        setInput(in[0], 1.0f);
        timer->process(ctx, in, out);
        setInput(in[0], 0.0f);
        for (int block = 0; block < 9; ++block) timer->process(ctx, in, out);
        setInput(in[1], 1.0f);
        timer->process(ctx, in, out);
        const float measured = out[0].data[0][0];
        const float expected = 10.0f * static_cast<float>(kSubBlockSize) / 48000.0f;
        check(std::abs(measured - expected) < 1e-4f, "pulse_timer must report the measured interval");
    }

    // Allpass modulado: el primer valor ya llega invertido y la energia aparece tras el retardo.
    {
        auto allpass = createWave1Module(spec::ModuleId::allpass_cv);
        check(allpass != nullptr, "allpass_cv adapter must exist");
        allpass->prepare(48000.0, 64);
        allpass->reset();
        allpass->setParam(spec::ParamId::allpass_cv_delay, 20.0f);
        PortBus in[2]{};
        PortBus out[1]{};
        setInput(in[0], 0.0f);
        setInput(in[1], 1.0f);
        in[0].data[0][0] = 1.0f;
        allpass->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] + 0.95f) < 0.02f, "allpass_cv must scale the first sample by minus the coefficient");
        setInput(in[0], 0.0f);
        float energy = 0.0f;
        for (int block = 0; block < 80; ++block)
        {
            allpass->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i) energy += std::abs(out[0].data[0][i]);
        }
        check(energy > 0.01f, "allpass_cv must return the delayed signal through its feedback path");
    }

    // Polarizador: el CV lleva la ganancia de +1 a -1.
    {
        auto polar = createWave1Module(spec::ModuleId::polarizer);
        check(polar != nullptr, "polarizer adapter must exist");
        polar->prepare(48000.0, 64);
        polar->reset();
        PortBus in[2]{};
        PortBus out[1]{};
        setInput(in[0], 0.5f);
        setInput(in[1], 1.0f);
        polar->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.5f) < 1e-5f, "polarizer at +1 must pass the signal");
        setInput(in[1], -1.0f);
        polar->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] + 0.5f) < 1e-5f, "polarizer at -1 must invert the signal");
    }

    // Alargador de compuerta: el disparo abre una compuerta que dura el tiempo pedido.
    {
        auto stretch = createWave1Module(spec::ModuleId::pulse_stretch);
        check(stretch != nullptr, "pulse_stretch adapter must exist");
        stretch->prepare(48000.0, 64);
        stretch->reset();
        stretch->setParam(spec::ParamId::pulse_stretch_length, 0.01f);
        PortBus in[1]{};
        PortBus out[1]{};
        setInput(in[0], 1.0f);
        stretch->process(ctx, in, out);
        check(out[0].data[0][0] > 0.5f, "pulse_stretch must open the gate on a trigger");
        setInput(in[0], 0.0f);
        for (int block = 0; block < 8; ++block) stretch->process(ctx, in, out);
        check(out[0].data[0][0] > 0.5f, "pulse_stretch must hold the gate after the trigger");
        for (int block = 0; block < 40; ++block) stretch->process(ctx, in, out);
        check(out[0].data[0][0] < 0.5f, "pulse_stretch must close the gate when the length is over");
    }

    // Envolvente hold/decay: sigue a la compuerta y cae en linea recta al soltarla.
    {
        auto env = createWave1Module(spec::ModuleId::hd_env);
        check(env != nullptr, "hd_env adapter must exist");
        env->prepare(48000.0, 64);
        env->reset();
        env->setParam(spec::ParamId::hd_env_decay, 0.01f);
        PortBus in[2]{};
        PortBus out[1]{};
        setInput(in[0], 1.0f);
        env->process(ctx, in, out);
        check(std::abs(out[0].data[0][kSubBlockSize - 1] - 1.0f) < 1e-4f, "hd_env must sit at full level while the gate is high");
        setInput(in[0], 0.0f);
        env->process(ctx, in, out);
        const float falling = out[0].data[0][0];
        check(falling > 0.9f && falling < 1.0f, "hd_env must start falling as soon as the gate drops");
        for (int block = 0; block < 40; ++block) env->process(ctx, in, out);
        check(out[0].data[0][0] < 1e-4f, "hd_env must reach zero when the decay time is over");
    }

    // Acumulador de CV: cada disparo suma la entrada y el reinicio lo borra.
    {
        auto accumulator = createWave1Module(spec::ModuleId::cv_accumulator);
        check(accumulator != nullptr, "cv_accumulator adapter must exist");
        accumulator->prepare(48000.0, 64);
        accumulator->reset();
        PortBus in[3]{};
        PortBus out[1]{};
        setInput(in[0], 0.25f);
        for (int step = 0; step < 3; ++step)
        {
            setInput(in[1], 1.0f);
            accumulator->process(ctx, in, out);
            setInput(in[1], 0.0f);
            accumulator->process(ctx, in, out);
        }
        check(std::abs(out[0].data[0][0] - 0.75f) < 1e-5f, "cv_accumulator must add the input on every trigger");
        setInput(in[2], 1.0f);
        accumulator->process(ctx, in, out);
        check(std::abs(out[0].data[0][0]) < 1e-6f, "cv_accumulator must clear on reset");
    }
}

void testWave23ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::euclidean_seq,
        spec::ModuleId::turing_seq,
        spec::ModuleId::bernoulli_gate,
        spec::ModuleId::chaos_lfo,
        spec::ModuleId::matrix_mixer_4x4,
        spec::ModuleId::quad_vca,
        spec::ModuleId::sub_octave,
        spec::ModuleId::karplus_string,
    };
    const char* const names[] = { "euclidean_seq", "turing_seq", "bernoulli_gate", "chaos_lfo",
                                  "matrix_mixer_4x4", "quad_vca", "sub_octave", "karplus_string" };

    for (std::size_t m = 0; m < 8; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave23DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto setInput = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };

    // Euclides: 8 pasos con 5 golpes dan 10110110; el reset prepara el paso 0.
    {
        auto seq = createWave1Module(spec::ModuleId::euclidean_seq);
        check(seq != nullptr, "euclidean_seq adapter must exist");
        seq->prepare(48000.0, 64);
        seq->reset();
        seq->setParam(spec::ParamId::euclidean_seq_steps, 8.0f);
        seq->setParam(spec::ParamId::euclidean_seq_pulses, 5.0f);
        PortBus in[2]{};
        PortBus out[2]{};
        std::array<float, 8> hits{};
        int accents = 0;
        for (std::size_t step = 0; step < hits.size(); ++step)
        {
            setInput(in[0], 1.0f);
            seq->process(ctx, in, out);
            hits[step] = out[0].data[0][0];
            if (out[1].data[0][0] > 0.5f) ++accents;
            setInput(in[0], 0.0f);
            seq->process(ctx, in, out);
        }
        const std::array<float, 8> expected{1.0f, 0.0f, 1.0f, 1.0f, 0.0f, 1.0f, 1.0f, 0.0f};
        for (std::size_t step = 0; step < hits.size(); ++step)
            check(hits[step] == expected[step], "euclidean_seq must follow the 8/5 Euclidean pattern");
        check(accents == 3, "euclidean_seq must accent the first hit of every group");

        setInput(in[1], 1.0f);
        seq->process(ctx, in, out);
        setInput(in[1], 0.0f);
        seq->process(ctx, in, out);
        setInput(in[0], 1.0f);
        seq->process(ctx, in, out);
        check(out[0].data[0][0] > 0.5f, "euclidean_seq must restart the cycle on reset");
    }

    // Turing: con probabilidad cero el registro rota y repite el bucle.
    {
        auto seq = createWave1Module(spec::ModuleId::turing_seq);
        check(seq != nullptr, "turing_seq adapter must exist");
        seq->prepare(48000.0, 64);
        seq->reset();
        seq->setParam(spec::ParamId::turing_seq_prob, 0.0f);
        seq->setParam(spec::ParamId::turing_seq_length, 8.0f);
        seq->setParam(spec::ParamId::turing_seq_range, 2.0f);
        PortBus in[2]{};
        PortBus out[2]{};
        std::array<float, 16> values{};
        for (std::size_t step = 0; step < values.size(); ++step)
        {
            setInput(in[0], 1.0f);
            seq->process(ctx, in, out);
            values[step] = out[0].data[0][0];
            check(out[1].data[0][0] > 0.5f, "turing_seq must pulse on every clock");
            setInput(in[0], 0.0f);
            seq->process(ctx, in, out);
        }
        for (std::size_t step = 0; step < 8; ++step)
            check(std::abs(values[step] - values[step + 8]) < 1e-5f, "turing_seq must loop when probability is zero");
        check(values[0] != values[1], "turing_seq must change note while the register rotates");
    }

    // Bernoulli: probabilidad 0 y 1 mandan el disparo a una salida fija.
    {
        auto gate = createWave1Module(spec::ModuleId::bernoulli_gate);
        check(gate != nullptr, "bernoulli_gate adapter must exist");
        gate->prepare(48000.0, 64);
        gate->reset();
        gate->setParam(spec::ParamId::bernoulli_gate_prob, 1.0f);
        PortBus in[2]{};
        PortBus out[2]{};
        setInput(in[0], 1.0f);
        gate->process(ctx, in, out);
        check(out[0].data[0][0] > 0.5f && out[1].data[0][0] < 0.5f, "bernoulli_gate at probability 1 must use output A");
        setInput(in[0], 0.0f);
        gate->process(ctx, in, out);
        gate->setParam(spec::ParamId::bernoulli_gate_prob, 0.0f);
        setInput(in[0], 1.0f);
        gate->process(ctx, in, out);
        check(out[0].data[0][0] < 0.5f && out[1].data[0][0] > 0.5f, "bernoulli_gate at probability 0 must use output B");
    }

    // Caos: tres voltajes acotados que se mueven sin volverse NaN.
    {
        auto chaos = createWave1Module(spec::ModuleId::chaos_lfo);
        check(chaos != nullptr, "chaos_lfo adapter must exist");
        chaos->prepare(48000.0, 64);
        chaos->reset();
        chaos->setParam(spec::ParamId::chaos_lfo_rate, 2.0f);
        PortBus in[1]{};
        PortBus out[3]{};
        float previous = 0.0f;
        bool moved = false;
        float maxAbs = 0.0f;
        for (int block = 0; block < 200; ++block)
        {
            chaos->process(ctx, in, out);
            const float x = out[0].data[0][0];
            check(std::isfinite(x), "chaos_lfo must stay finite");
            check(std::abs(x) <= 1.0f, "chaos_lfo must stay inside one volt");
            if (block > 0 && std::abs(x - previous) > 1e-4f) moved = true;
            maxAbs = std::max(maxAbs, std::abs(x));
            previous = x;
        }
        check(moved, "chaos_lfo must keep moving");
        check(maxAbs > 0.05f, "chaos_lfo must cover a useful range");
    }

    // Matriz 4x4: cada cruce multiplica la entrada por su atenuador bipolar.
    {
        auto matrix = createWave1Module(spec::ModuleId::matrix_mixer_4x4);
        check(matrix != nullptr, "matrix_mixer_4x4 adapter must exist");
        matrix->prepare(48000.0, 64);
        matrix->reset();
        matrix->setParam(spec::ParamId::matrix_mixer_4x4_g12, 0.5f);
        matrix->setParam(spec::ParamId::matrix_mixer_4x4_g21, -1.0f);
        PortBus in[4]{};
        PortBus out[4]{};
        setInput(in[0], 0.5f);
        setInput(in[1], 0.2f);
        matrix->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.3f) < 1e-5f, "matrix_mixer_4x4 must sum bipolar contributions");
        check(std::abs(out[1].data[0][0] - 0.45f) < 1e-5f, "matrix_mixer_4x4 must scale crossings independently");
    }

    // Cuadruple VCA: nivel, CV y respuesta, con mezcla de los cuatro canales.
    {
        auto quad = createWave1Module(spec::ModuleId::quad_vca);
        check(quad != nullptr, "quad_vca adapter must exist");
        quad->prepare(48000.0, 64);
        quad->reset();
        quad->setParam(spec::ParamId::quad_vca_level_1, 0.8f);
        quad->setParam(spec::ParamId::quad_vca_response, 1.0f);
        PortBus in[8]{};
        PortBus out[5]{};
        setInput(in[0], 0.8f);
        setInput(in[1], 0.8f);
        setInput(in[4], 1.0f);
        setInput(in[5], 0.5f);
        quad->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.64f) < 1e-5f, "quad_vca must apply level and full CV");
        check(std::abs(out[1].data[0][0] - 0.16f) < 1e-5f, "quad_vca exponential response must square the CV");
        check(std::abs(out[4].data[0][0] - 0.4f) < 1e-5f, "quad_vca must sum the channels on the mix output");
    }

    // Suboctavas: una onda cuadrada de 100 Hz produce una sub de 50 Hz.
    {
        auto sub = createWave1Module(spec::ModuleId::sub_octave);
        check(sub != nullptr, "sub_octave adapter must exist");
        sub->prepare(48000.0, 64);
        sub->reset();
        PortBus in[1]{};
        PortBus out[3]{};
        int transitions = 0;
        float previous = out[0].data[0][0];
        for (int block = 0; block < 1500; ++block)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const int phase = static_cast<int>((block * static_cast<int>(kSubBlockSize) + static_cast<int>(i)) / 240);
                in[0].data[0][i] = (phase % 2 == 0) ? 0.5f : -0.5f;
            }
            sub->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "sub_octave must stay finite");
                if ((value > 0.0f) != (previous > 0.0f)) ++transitions;
                previous = value;
            }
        }
        check(transitions >= 35 && transitions <= 65, "sub_octave must halve the input frequency");
    }

    // Cuerda Karplus-Strong: suena tras el disparo, a la altura pedida y se apaga sola.
    {
        auto string = createWave1Module(spec::ModuleId::karplus_string);
        check(string != nullptr, "karplus_string adapter must exist");
        string->prepare(48000.0, 64);
        string->reset();
        PortBus in[2]{};
        PortBus out[1]{};
        string->process(ctx, in, out);
        float silence = 0.0f;
        for (std::size_t i = 0; i < kSubBlockSize; ++i) silence += std::abs(out[0].data[0][i]);
        check(silence < 1e-6f, "karplus_string must stay silent until triggered");

        setInput(in[1], 1.0f);
        string->process(ctx, in, out);
        setInput(in[1], 0.0f);
        std::array<float, 1600> samples{};
        float peak = 0.0f;
        for (int block = 0; block < 100; ++block)
        {
            string->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                const float value = out[0].data[0][i];
                check(std::isfinite(value), "karplus_string must stay finite");
                peak = std::max(peak, std::abs(value));
                samples[static_cast<std::size_t>(block) * kSubBlockSize + i] = value;
            }
        }
        check(peak > 0.01f, "karplus_string must ring after the trigger");
        // A 261.6 Hz string repeats every ~184 samples: ese retardo correlaciona
        // mucho mejor que medio periodo, aunque el ataque aun tenga ruido.
        const auto meanDiff = [&samples](std::size_t lag) {
            float sum = 0.0f;
            for (std::size_t i = 0; i + lag < 1000; ++i) sum += std::abs(samples[i] - samples[i + lag]);
            return sum / static_cast<float>(1000 - lag);
        };
        const float periodDiff = meanDiff(184);
        const float halfDiff = meanDiff(92);
        check(periodDiff < halfDiff * 0.7f, "karplus_string must ring near the requested pitch");
    }
}

void testWave24ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::const_cv,
        spec::ModuleId::drum_synth,
        spec::ModuleId::braids_macro,
        spec::ModuleId::multiladder,
        spec::ModuleId::physical_bar,
        spec::ModuleId::ana_kick,
    };
    const char* const names[] = { "const_cv", "drum_synth", "braids_macro",
                                  "multiladder", "physical_bar", "ana_kick" };

    for (std::size_t m = 0; m < 6; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave24DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto fill = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };
    const auto blockPeak = [](const PortBus& bus) {
        float peak = 0.0f;
        for (std::size_t i = 0; i < kSubBlockSize; ++i) peak = std::max(peak, std::abs(bus.data[0][i]));
        return peak;
    };
    const auto risingCrossings = [](const float* samples, std::size_t count) {
        int crossings = 0;
        for (std::size_t i = 1; i < count; ++i)
            if (samples[i - 1] <= 0.0f && samples[i] > 0.0f) ++crossings;
        return crossings;
    };

    // CV constante: bipolar pasa el valor tal cual y unipolar reescala -1..1 a 0..1.
    {
        auto cv = createWave1Module(spec::ModuleId::const_cv);
        check(cv != nullptr, "const_cv adapter must exist");
        cv->prepare(48000.0, 64);
        cv->reset();
        cv->setParam(spec::ParamId::const_cv_value, 0.5f);
        cv->setParam(spec::ParamId::const_cv_mode, 0.0f);
        PortBus out[1]{};
        cv->process(ctx, nullptr, out);
        check(std::abs(out[0].data[0][0] - 0.5f) < 1e-6f, "const_cv must output the bipolar value");
        cv->setParam(spec::ParamId::const_cv_mode, 1.0f);
        cv->setParam(spec::ParamId::const_cv_value, -0.2f);
        cv->process(ctx, nullptr, out);
        check(std::abs(out[0].data[0][0] - 0.4f) < 1e-6f, "const_cv must rescale into the unipolar range");
    }

    // Bombo: el disparo suena y decae; la saturación recorta el pico.
    {
        auto clean = createWave1Module(spec::ModuleId::ana_kick);
        auto driven = createWave1Module(spec::ModuleId::ana_kick);
        check(clean != nullptr && driven != nullptr, "ana_kick adapter must exist");
        clean->prepare(48000.0, 64);
        driven->prepare(48000.0, 64);
        clean->reset();
        driven->reset();
        clean->setParam(spec::ParamId::ana_kick_decay, 0.2f);
        driven->setParam(spec::ParamId::ana_kick_decay, 0.2f);
        clean->setParam(spec::ParamId::ana_kick_drive, 0.8f);
        driven->setParam(spec::ParamId::ana_kick_drive, 0.8f);
        driven->setParam(spec::ParamId::ana_kick_sat, 0.9f);
        PortBus in[2]{};
        PortBus out[1]{};
        const auto runHit = [&](const std::shared_ptr<IModuleDsp>& module) {
            float energy = 0.0f;
            std::array<PortBus, 1> out{};
            for (int block = 0; block < 64; ++block)
            {
                fill(in[0], block == 0 ? 1.0f : 0.0f);
                module->process(ctx, in, out.data());
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                    energy += out[0].data[0][i] * out[0].data[0][i];
            }
            return energy;
        };
        const float cleanEnergy = runHit(clean);
        const float drivenEnergy = runHit(driven);
        check(cleanEnergy > 0.0f, "ana_kick must thump on a trigger");
        check(drivenEnergy < cleanEnergy * 0.8f, "ana_kick saturation must tame the output level");
        fill(in[0], 0.0f);
        clean->setParam(spec::ParamId::ana_kick_decay, 0.0f);
        fill(in[0], 1.0f);
        clean->process(ctx, in, out);
        fill(in[0], 0.0f);
        for (int block = 0; block < 1600; ++block) clean->process(ctx, in, out);
        check(blockPeak(out[0]) < 0.01f, "ana_kick must fall silent after the decay");
    }

    // Oscilador macro: 1V/oct dobla la frecuencia y el color cambia el timbre.
    {
        auto osc = createWave1Module(spec::ModuleId::braids_macro);
        check(osc != nullptr, "braids_macro adapter must exist");
        osc->prepare(48000.0, 64);
        osc->reset();
        osc->setParam(spec::ParamId::braids_macro_shape, 0.33f);
        osc->setParam(spec::ParamId::braids_macro_timbre, 0.0f);
        PortBus in[3]{};
        PortBus out[1]{};
        std::array<float, 320 * kSubBlockSize> buffer{};
        fill(in[0], 0.0f);
        for (int block = 0; block < 320; ++block)
        {
            osc->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i) buffer[static_cast<std::size_t>(block) * kSubBlockSize + i] = out[0].data[0][i];
        }
        const int lowCrossings = risingCrossings(buffer.data(), buffer.size());
        fill(in[0], 1.0f);
        for (int block = 0; block < 320; ++block)
        {
            osc->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i) buffer[static_cast<std::size_t>(block) * kSubBlockSize + i] = out[0].data[0][i];
        }
        const int highCrossings = risingCrossings(buffer.data(), buffer.size());
        check(lowCrossings > 10, "braids_macro must oscillate at audio rate");
        check(highCrossings > lowCrossings * 3 / 2, "braids_macro must track one volt per octave");

        fill(in[0], 0.0f);
        osc->setParam(spec::ParamId::braids_macro_color, 0.0f);
        osc->process(ctx, in, out);
        const float dark = blockPeak(out[0]);
        osc->setParam(spec::ParamId::braids_macro_color, 1.0f);
        osc->process(ctx, in, out);
        const float bright = blockPeak(out[0]);
        check(bright > dark, "braids_macro color must tilt the spectrum towards the raw shape");
    }

    // Ladder: a corte bajo ahoga un tono agudo, a corte alto lo deja pasar.
    {
        auto filter = createWave1Module(spec::ModuleId::multiladder);
        check(filter != nullptr, "multiladder adapter must exist");
        filter->prepare(48000.0, 64);
        filter->reset();
        filter->setParam(spec::ParamId::multiladder_cutoff, 0.1f);
        filter->setParam(spec::ParamId::multiladder_spread, 0.0f);
        filter->setParam(spec::ParamId::multiladder_resonance, 0.1f);
        PortBus in[4]{};
        PortBus out[1]{};
        const auto runTone = [&](float cutoff) {
            filter->reset();
            filter->setParam(spec::ParamId::multiladder_cutoff, cutoff);
            float phase = 0.0f;
            float sum = 0.0f;
            for (int block = 0; block < 64; ++block)
            {
                for (std::size_t i = 0; i < kSubBlockSize; ++i)
                {
                    in[0].data[0][i] = std::sin(6.2831853f * phase) * 0.5f;
                    phase += 1000.0f / 48000.0f;
                    if (phase >= 1.0f) phase -= 1.0f;
                }
                filter->process(ctx, in, out);
                if (block >= 48)
                    for (std::size_t i = 0; i < kSubBlockSize; ++i) sum += out[0].data[0][i] * out[0].data[0][i];
            }
            return std::sqrt(sum / static_cast<float>(16 * kSubBlockSize));
        };
        const float lowRms = runTone(0.1f);
        const float openRms = runTone(1.0f);
        check(openRms > 0.05f, "multiladder must pass a tone with the cutoff open");
        check(lowRms < openRms * 0.5f, "multiladder must attenuate a tone below the cutoff");
    }

    // Barra modal: el golpe resuena y se apaga con damping alto.
    {
        auto bar = createWave1Module(spec::ModuleId::physical_bar);
        check(bar != nullptr, "physical_bar adapter must exist");
        bar->prepare(48000.0, 64);
        bar->reset();
        bar->setParam(spec::ParamId::physical_bar_decay, 0.0f);
        bar->setParam(spec::ParamId::physical_bar_damping, 1.0f);
        PortBus in[3]{};
        PortBus out[1]{};
        fill(in[0], 1.0f);
        bar->process(ctx, in, out);
        const float strike = blockPeak(out[0]);
        check(strike > 0.02f, "physical_bar must ring after the trigger");
        fill(in[0], 0.0f);
        for (int block = 0; block < 120; ++block) bar->process(ctx, in, out);
        check(blockPeak(out[0]) < strike * 0.1f, "physical_bar must decay with heavy damping");
    }

    // Bateria: membrana y ruido conviven y la cola se apaga.
    {
        auto drum = createWave1Module(spec::ModuleId::drum_synth);
        check(drum != nullptr, "drum_synth adapter must exist");
        drum->prepare(48000.0, 64);
        drum->reset();
        drum->setParam(spec::ParamId::drum_synth_m_decay, 0.0f);
        drum->setParam(spec::ParamId::drum_synth_s_decay, 0.0f);
        drum->setParam(spec::ParamId::drum_synth_mix, 0.5f);
        PortBus in[3]{};
        PortBus out[1]{};
        fill(in[0], 1.0f);
        fill(in[1], 1.0f);
        drum->process(ctx, in, out);
        check(blockPeak(out[0]) > 0.1f, "drum_synth must sound on a trigger");
        fill(in[0], 0.0f);
        for (int block = 0; block < 1600; ++block) drum->process(ctx, in, out);
        check(blockPeak(out[0]) < 0.02f, "drum_synth must fall silent after the decay");
    }
}

void testWave26ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::triggered_buffer,
        spec::ModuleId::ppq2resolution,
        spec::ModuleId::ahd_delayed,
        spec::ModuleId::dual_multi_wave,
        spec::ModuleId::stereo_vol,
    };
    const char* const names[] = { "triggered_buffer", "ppq2resolution", "ahd_delayed",
                                  "dual_multi_wave", "stereo_vol" };

    for (std::size_t m = 0; m < 5; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave26DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto fill = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };

    // triggered_buffer: finite output
    {
        auto m = createWave1Module(spec::ModuleId::triggered_buffer);
        check(m != nullptr, "triggered_buffer adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        PortBus in[2]{}; PortBus out[1]{};
        fill(in[0], 0.1f); fill(in[1], 0.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]), "triggered_buffer must produce finite output");
    }
    // ppq2resolution: finite output
    {
        auto m = createWave1Module(spec::ModuleId::ppq2resolution);
        check(m != nullptr, "ppq2resolution adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        PortBus in[2]{}; PortBus out[1]{};
        fill(in[0], 24.0f); fill(in[1], 0.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]), "ppq2resolution must produce finite output");
    }
    // ahd_delayed: finite output
    {
        auto m = createWave1Module(spec::ModuleId::ahd_delayed);
        check(m != nullptr, "ahd_delayed adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::ahd_delayed_delay, 0.2f);
        m->setParam(spec::ParamId::ahd_delayed_a, 0.1f);
        m->setParam(spec::ParamId::ahd_delayed_d, 0.3f);
        PortBus in[1]{}; PortBus out[1]{};
        fill(in[0], 1.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]), "ahd_delayed must produce finite output");
    }
    // dual_multi_wave: finite output
    {
        auto m = createWave1Module(spec::ModuleId::dual_multi_wave);
        check(m != nullptr, "dual_multi_wave adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::dual_multi_wave_pitch, 0.0f);
        m->setParam(spec::ParamId::dual_multi_wave_pw, 0.5f);
        m->setParam(spec::ParamId::dual_multi_wave_amp, 1.0f);
        m->setParam(spec::ParamId::dual_multi_wave_unipolar, 0.0f);
        m->setParam(spec::ParamId::dual_multi_wave_wave, 2.0f);
        PortBus in[6]{}; PortBus out[2]{};
        for (int i=0;i<6;i++) fill(in[i], 0.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]) && std::isfinite(out[1].data[0][0]), "dual_multi_wave must produce finite output");
    }
    // stereo_vol: finite output
    {
        auto m = createWave1Module(spec::ModuleId::stereo_vol);
        check(m != nullptr, "stereo_vol adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        PortBus in[3]{}; PortBus out[2]{};
        fill(in[0], 0.5f); fill(in[1], -0.5f); fill(in[2], 0.8f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]) && std::isfinite(out[1].data[0][0]), "stereo_vol must produce finite output");
    }
}

void testWave25DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto fill = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };
    const auto blockPeak = [](const PortBus& bus) {
        float peak = 0.0f;
        for (std::size_t i = 0; i < kSubBlockSize; ++i) peak = std::max(peak, std::abs(bus.data[0][i]));
        return peak;
    };
    const auto countRisingEdges = [](const PortBus& bus) {
        int edges = 0;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
            if (bus.data[0][i] > 0.5f && (i == 0 || bus.data[0][i - 1] <= 0.5f)) ++edges;
        return edges;
    };

    // Multiplicador de reloj: un reloj medido a 64 samples sale como cuatro pulsos.
    {
        auto clock = createWave1Module(spec::ModuleId::clock_multiplier);
        check(clock != nullptr, "clock_multiplier adapter must exist");
        clock->prepare(48000.0, 64);
        clock->reset();
        clock->setParam(spec::ParamId::clock_multiplier_mult, 2.0f);
        clock->setParam(spec::ParamId::clock_multiplier_swing, 0.5f);
        PortBus in[2]{};
        PortBus out[1]{};
        fill(in[0], 0.0f);
        in[0].data[0][0] = 1.0f;
        clock->process(ctx, in, out);
        fill(in[0], 0.0f);
        // Siete bloques en silencio fijan un periodo de 512 samples.
        for (int block = 0; block < 7; ++block) clock->process(ctx, in, out);
        in[0].data[0][0] = 1.0f;
        int pulses = 0;
        float previous = 0.0f;
        for (int block = 0; block < 8; ++block)
        {
            clock->process(ctx, in, out);
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (out[0].data[0][i] > 0.5f && previous <= 0.5f) ++pulses;
                previous = out[0].data[0][i];
            }
            fill(in[0], 0.0f);
        }
        check(pulses == 2, "clock_multiplier must halve the measured period");
        fill(in[1], 1.0f);
        clock->process(ctx, in, out);
        check(blockPeak(out[0]) < 1e-6f, "clock_multiplier reset must clear the burst");
        fill(in[1], 0.0f);
    }

    // Sumador de precision: cada ganancia pesa su entrada y offset desplaza la suma.
    {
        auto adder = createWave1Module(spec::ModuleId::precision_adder);
        check(adder != nullptr, "precision_adder adapter must exist");
        adder->prepare(48000.0, 64);
        adder->reset();
        adder->setParam(spec::ParamId::precision_adder_gain_a, 1.0f);
        adder->setParam(spec::ParamId::precision_adder_gain_b, 0.5f);
        adder->setParam(spec::ParamId::precision_adder_gain_c, -1.0f);
        adder->setParam(spec::ParamId::precision_adder_offset, 0.25f);
        PortBus in[3]{};
        PortBus out[1]{};
        fill(in[0], 0.1f);
        fill(in[1], 0.2f);
        fill(in[2], 0.3f);
        adder->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 0.15f) < 1e-5f, "precision_adder must weight and offset the sum");
    }

    // Retencion de pico: guarda el maximo, lo deja caer y reset lo pone a cero.
    {
        auto hold = createWave1Module(spec::ModuleId::peak_hold);
        check(hold != nullptr, "peak_hold adapter must exist");
        hold->prepare(48000.0, 64);
        hold->reset();
        hold->setParam(spec::ParamId::peak_hold_decay, 0.0f);
        hold->setParam(spec::ParamId::peak_hold_threshold, 0.0f);
        PortBus in[2]{};
        PortBus out[1]{};
        fill(in[0], 0.0f);
        in[0].data[0][0] = 0.8f;
        hold->process(ctx, in, out);
        check(out[0].data[0][0] > 0.79f, "peak_hold must capture the peak");
        fill(in[0], 0.0f);
        for (int block = 0; block < 8; ++block) hold->process(ctx, in, out);
        check(blockPeak(out[0]) < 0.79f, "peak_hold must let the peak fall");
        fill(in[1], 1.0f);
        hold->process(ctx, in, out);
        check(blockPeak(out[0]) < 1e-6f, "peak_hold reset must clear the value");
        fill(in[1], 0.0f);
    }

    // Ancho estereo: a 0 las dos salidas coinciden, por encima de 1 se separan.
    {
        auto width = createWave1Module(spec::ModuleId::stereo_width);
        check(width != nullptr, "stereo_width adapter must exist");
        width->prepare(48000.0, 64);
        width->reset();
        width->setParam(spec::ParamId::stereo_width_width, 0.0f);
        width->setParam(spec::ParamId::stereo_width_bass_mono, 0.0f);
        width->setParam(spec::ParamId::stereo_width_level, 1.0f);
        PortBus in[3]{};
        PortBus out[2]{};
        fill(in[0], 1.0f);
        fill(in[1], 0.0f);
        width->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - out[1].data[0][0]) < 1e-6f, "stereo_width 0 must fold to mono");
        width->setParam(spec::ParamId::stereo_width_width, 2.0f);
        width->process(ctx, in, out);
        check(out[0].data[0][0] > 1.2f && out[1].data[0][0] < 0.0f, "stereo_width must widen the side component");
    }

    // Ping pong: el impulso sale por un canal y vuelve por el otro.
    {
        auto delay = createWave1Module(spec::ModuleId::ping_pong_delay);
        check(delay != nullptr, "ping_pong_delay adapter must exist");
        delay->prepare(48000.0, 64);
        delay->reset();
        delay->setParam(spec::ParamId::ping_pong_delay_time, 0.0f);
        delay->setParam(spec::ParamId::ping_pong_delay_feedback, 0.6f);
        delay->setParam(spec::ParamId::ping_pong_delay_mix, 1.0f);
        PortBus in[2]{};
        PortBus out[2]{};
        fill(in[0], 0.0f);
        fill(in[1], 0.0f);
        in[0].data[0][0] = 1.0f;
        float peakL = 0.0f;
        float peakR = 0.0f;
        for (int block = 0; block < 40; ++block)
        {
            delay->process(ctx, in, out);
            peakL = std::max(peakL, blockPeak(out[0]));
            peakR = std::max(peakR, blockPeak(out[1]));
            fill(in[0], 0.0f);
        }
        check(peakL > 0.1f && peakR > 0.1f, "ping_pong_delay must bounce the tail across channels");
    }

    // Conmutador de octavas: transporta en octavas enteras y el CV se cuantiza.
    {
        auto octave = createWave1Module(spec::ModuleId::octave_switch);
        check(octave != nullptr, "octave_switch adapter must exist");
        octave->prepare(48000.0, 64);
        octave->reset();
        octave->setParam(spec::ParamId::octave_switch_up, 1.0f);
        octave->setParam(spec::ParamId::octave_switch_down, 0.0f);
        octave->setParam(spec::ParamId::octave_switch_smooth, 0.0f);
        PortBus in[2]{};
        PortBus out[1]{};
        fill(in[0], 0.25f);
        fill(in[1], 0.0f);
        octave->process(ctx, in, out);
        check(std::abs(out[0].data[0][0] - 1.25f) < 1e-5f, "octave_switch must add whole octaves");
        octave->setParam(spec::ParamId::octave_switch_down, 2.0f);
        octave->process(ctx, in, out);
        check(std::abs(out[0].data[0][kSubBlockSize - 1] + 0.75f) < 1e-5f, "octave_switch must subtract whole octaves");
        fill(in[1], 1.4f);
        octave->process(ctx, in, out);
        check(std::abs(out[0].data[0][kSubBlockSize - 1] - 0.25f) < 1e-5f, "octave_switch must quantize the CV shift");
    }
}

int main()
{
    try
    {
        testTopologicalOrder();
        testSingleInputAndNormalledOverride();
        testFeedbackCycleDelay();
        testRcuSwapAndParamQueue();
        testResilienceSampleRatesBlocksAndNan();
        testDcBlockerAttenuatesStaticDc();
        testClassicMonoBassEndToEnd();
        testWasmCAbiEndToEnd();
        testWasmMidiOutDrain();
        testSystemSettingsScaffoldAndJson();
        testMacroMappingSsotAndDirtyMask();
        testUtilityConversionModules();
        testWave5And7ModulesRuntimeFinite();
        testWave236ModulesRuntimeFinite();
        testRemainingModulesRuntimeFinite();
        testPolyphonicVoiceAllocation();
        testPolyphonicVoiceStealingBeyondCapacity();
        testPolyphonicAudioChain();
        testTransportSetAndClamp();
        testMidiPortChannelRouting();
        testAudioBusPairRouting();
        testWavetableOscModule();
        testTiarSelfPmModule();
        testDrjMultiLfoModule();
        testMidiOutRouting();
        testMidiOutDoesNotEchoHostInput();
        testWave10ModulesRuntimeFinite();
        testWave11ModulesRuntimeFinite();
        testWave12ModulesRuntimeFinite();
        testWave13ModulesRuntimeFinite();
        testWave14ModulesRuntimeFinite();
        testWave14DspBehavior();
        testWave15ModulesRuntimeFinite();
        testWave15DspBehavior();
        testWave16ModulesRuntimeFinite();
        testWave16DspBehavior();
        testWave17ModulesRuntimeFinite();
        testWave17DspBehavior();
        testWave18ModulesRuntimeFinite();
        testWave18DspBehavior();
        testWave19ModulesRuntimeFinite();
        testWave19DspBehavior();
        testWave20ModulesRuntimeFinite();
        testWave20DspBehavior();
        testWave21ModulesRuntimeFinite();
        testWave21DspBehavior();
        testWave22ModulesRuntimeFinite();
        testWave22DspBehavior();
        testWave23ModulesRuntimeFinite();
        testWave23DspBehavior();
        testWave24ModulesRuntimeFinite();
        testWave24DspBehavior();
        testWave25DspBehavior();
        testWave26ModulesRuntimeFinite();
        testWave26DspBehavior();
        std::cout << "ALL_PHASE1_CORE_TESTS_PASSED (53/53)\n";
        return 0;
    }
    catch (const std::exception& ex)
    {
        std::cerr << "TEST_FAILURE: " << ex.what() << "\n";
        return 1;
    }
}
