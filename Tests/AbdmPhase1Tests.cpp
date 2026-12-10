#include "Core/AbdmMacroMapping.h"
#include "Core/AbdmSystemSettings.h"
#include "Core/AbdmWasmBridge.h"
#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Core/ModularSession.h"
#include "Modules/KsolotiModules.h"
#include "Modules/Wave1Modules.h"
#include "Modules/UtilityModules.h"
#include "Modules/Wave5Modules.h"
#include "Modules/Wave6Modules.h"
#include "Modules/Wave8Modules.h"
#include "Modules/Wave9Modules.h"
#include "Modules/Wave10Modules.h"
#include "Modules/Wave20KsolotiModules.h"
#include "Modules/Wave21KsolotiModules.h"
#include "Modules/Wave13Modules.h"
#include "Modules/Wave29PolyModules.h"
#include "Modules/Wave33MutableModules.h"
#include "Modules/Wave28GridsPatterns.h"
#include "Modules/Wave28MutableModules.h"
#include "Modules/Wave36FftModules.h"
#include "Modules/Wave37PdDspModules.h"
#include "stmlib/utils/random.h"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstring>
#include <iostream>
#include <limits>
#include <memory>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace {

using namespace abd::axmod;
using namespace abd::axmod::dsp;


void check(bool cond, const char* msg)
{
    if (!cond) throw std::runtime_error(msg);
}

class SignalProbeSourceNode final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::vu_scope; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext&, const PortBus*, PortBus* outputs) noexcept override
    {
        if (outputs == nullptr) return;
        outputs[0].activeChannels = channels;
        for (std::uint32_t ch = 0; ch < channels; ++ch)
            for (int i = 0; i < kSubBlockSize; ++i) outputs[0].data[ch][i] = static_cast<float>(ch + 1) * value;
    }

    std::uint32_t channels{1};
    float value{0.25f};
};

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
        PortBus adsrIn[6]{}; adsrIn[0].copyFrom(midiOut[1]); adsrIn[1].copyFrom(midiOut[2]); adsr->process(ctx, adsrIn, adsrOut);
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
        PortBus in[10]{};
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

    // Hard sync on port 9 resets all partial phases on rising edge only.
    auto oscSync = createWave1Module(spec::ModuleId::sine_harmonics);
    auto oscFree = createWave1Module(spec::ModuleId::sine_harmonics);
    oscSync->prepare(48000.0, 64);
    oscFree->prepare(48000.0, 64);
    oscSync->setParam(spec::ParamId::sine_harmonics_fund, 1.0f);
    oscFree->setParam(spec::ParamId::sine_harmonics_fund, 1.0f);
    std::array<PortBus, 10> inSync{};
    std::array<PortBus, 10> inFree{};
    for (auto& b : inSync) b.activeChannels = 1;
    for (auto& b : inFree) b.activeChannels = 1;
    PortBus outSync{};
    PortBus outFree{};
    ProcessContext ctxWarm{48000.0, 16};
    for (int b = 0; b < 4; ++b)
    {
        oscSync->process(ctxWarm, inSync.data(), &outSync);
        oscFree->process(ctxWarm, inFree.data(), &outFree);
    }
    for (std::uint32_t i = 0; i < 8; ++i) inSync[9].data[0][i] = 1.0f;
    ProcessContext ctxEdge{48000.0, 8};
    oscSync->process(ctxEdge, inSync.data(), &outSync);
    oscFree->process(ctxEdge, inFree.data(), &outFree);
    check(std::abs(outSync.data[0][0]) < 1e-4f, "sine_harmonics sync rising edge resets phase to zero");
    check(std::abs(outSync.data[0][1]) > 0.01f, "sine_harmonics sync advances normally while held high");
    check(std::abs(outSync.data[0][0] - outFree.data[0][0]) > 0.05f, "sine_harmonics sync diverges from free oscillator");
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
        PortBus in[10]{};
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
        PortBus in[4]{};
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

    // Sync duro: cada flanco reinicia la fase; mantenerlo alto no vuelve a reiniciar.
    {
        auto synced = createWave1Module(spec::ModuleId::pm_sine);
        auto free = createWave1Module(spec::ModuleId::pm_sine);
        check(synced != nullptr && free != nullptr, "pm_sine adapter must exist");
        synced->prepare(48000.0, 64);
        free->prepare(48000.0, 64);
        synced->setParam(spec::ParamId::pm_sine_freq, 0.05f);
        free->setParam(spec::ParamId::pm_sine_freq, 0.05f);
        PortBus in[3]{};
        PortBus inFree[3]{};
        PortBus out[1]{};
        PortBus outFree[1]{};
        // Primer bloque sin sync: la fase queda en 0.8 de ciclo.
        synced->process(ctx, in, out);
        free->process(ctx, inFree, outFree);
        for (std::size_t i = 0; i < kSubBlockSize; ++i) in[2].data[0][i] = 1.0f;
        synced->process(ctx, in, out);
        free->process(ctx, inFree, outFree);
        check(std::abs(out[0].data[0][0]) < 0.001f, "pm_sine must restart the cycle on the sync edge");
        check(std::abs(out[0].data[0][1] - 0.309f) < 0.01f, "pm_sine must keep counting from zero after the edge");
        check(outFree[0].data[0][0] < -0.9f, "without sync the phase keeps its course");
        // El sync sostenido no vuelve a disparar: solo cuenta el flanco de subida.
        synced->process(ctx, in, out);
        check(out[0].data[0][0] < -0.9f, "a held sync must not retrigger every sample");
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

void testWave27ModulesRuntimeFinite()
{
    const spec::ModuleId ids[] = {
        spec::ModuleId::brds_sawswarm,
        spec::ModuleId::brds_vosim,
        spec::ModuleId::brds_fm,
        spec::ModuleId::brds_feedbackfm,
        spec::ModuleId::brds_plucked,
        spec::ModuleId::brds_struckbell,
        spec::ModuleId::rngs_reverb,
    };
    const char* const names[] = { "brds_sawswarm", "brds_vosim", "brds_fm", "brds_feedbackfm",
                                  "brds_plucked", "brds_struckbell", "rngs_reverb" };

    for (std::size_t m = 0; m < 7; ++m)
        checkModuleRuntimeFinite(ids[m], names[m]);
}

void testWave27DspBehavior()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    const auto fill = [](PortBus& bus, float value) {
        for (std::size_t i = 0; i < kSubBlockSize; ++i) bus.data[0][i] = value;
    };
    const auto peak = [](const PortBus& bus) {
        float value = 0.0f;
        for (std::size_t i = 0; i < kSubBlockSize; ++i) value = std::max(value, std::abs(bus.data[0][i]));
        return value;
    };

    // Siete sierras: suenan con timbre alto y color medio.
    {
        auto m = createWave1Module(spec::ModuleId::brds_sawswarm);
        check(m != nullptr, "brds_sawswarm adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::brds_sawswarm_timbre, 110.0f);
        m->setParam(spec::ParamId::brds_sawswarm_color, 90.0f);
        PortBus in[5]{}; PortBus out[1]{};
        m->process(ctx, in, out);
        check(peak(out[0]) > 0.01f, "brds_sawswarm must sound");
    }

    // VOSIM: dos formantes ventaneados por la envolvente de campana.
    {
        auto m = createWave1Module(spec::ModuleId::brds_vosim);
        check(m != nullptr, "brds_vosim adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        PortBus in[4]{}; PortBus out[1]{};
        m->process(ctx, in, out);
        check(peak(out[0]) > 0.01f, "brds_vosim must sound");
        fill(in[3], 1.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]), "brds_vosim must survive a hard sync");
    }

    // FM: el indice de timbre cambia el contenido sin salirse de rango.
    {
        auto m = createWave1Module(spec::ModuleId::brds_fm);
        check(m != nullptr, "brds_fm adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::brds_fm_timbre, 100.0f);
        m->setParam(spec::ParamId::brds_fm_color, 80.0f);
        PortBus in[3]{}; PortBus out[1]{};
        m->process(ctx, in, out);
        check(peak(out[0]) > 0.2f, "brds_fm must modulate a carrier");
    }

    // Cuerda pulsada: el disparo excita y la cuerda pierde energia.
    {
        auto m = createWave1Module(spec::ModuleId::brds_plucked);
        check(m != nullptr, "brds_plucked adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::brds_plucked_pitch, 24.0f);
        m->setParam(spec::ParamId::brds_plucked_timbre, 0.0f);
        PortBus in[4]{}; PortBus out[1]{};
        fill(in[3], 1.0f);
        m->process(ctx, in, out);
        const float struck = peak(out[0]);
        check(struck > 0.02f, "brds_plucked must ring after STRIKE");
        fill(in[3], 0.0f);
        for (int block = 0; block < 400; ++block) m->process(ctx, in, out);
        check(peak(out[0]) < struck * 0.9f, "brds_plucked must decay");
    }

    // Nota 60: Braids dobla el incremento al final de RenderPlucked, asi que la
    // cuerda suena una octava por encima (523,25 Hz) y no a 261,63 Hz.
    {
        auto m = createWave1Module(spec::ModuleId::brds_plucked);
        check(m != nullptr, "brds_plucked adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::brds_plucked_timbre, 100.0f);
        m->setParam(spec::ParamId::brds_plucked_color, 40.0f);
        PortBus in[4]{};
        PortBus out[1]{};
        constexpr std::size_t kTotal = 4096;
        std::array<float, kTotal> buffer{};
        for (std::size_t block = 0; block < kTotal / kSubBlockSize; ++block)
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                in[3].data[0][i] = (block == 0 && i == 0) ? 1.0f : 0.0f;
            m->process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                buffer[block * kSubBlockSize + i] = out[0].data[0][i];
        }

        // Autocorrelacion normalizada sobre una ventana ya estabilizada: el
        // desfase con mayor correlacion es el periodo de la cuerda.
        const auto correlation = [&](std::size_t lag) {
            double dot = 0.0;
            double left = 0.0;
            double right = 0.0;
            for (std::size_t i = 0; i < 2048; ++i)
            {
                const double a = buffer[1600 + i];
                const double b = buffer[1600 + i + lag];
                dot += a * b;
                left += a * a;
                right += b * b;
            }
            return static_cast<float>(dot / (std::sqrt(left * right) + 1.0e-12));
        };
        float bestCorrelation = -2.0f;
        std::size_t bestLag = 0;
        for (std::size_t lag = 60; lag <= 130; ++lag)
        {
            const float c = correlation(lag);
            if (c > bestCorrelation)
            {
                bestCorrelation = c;
                bestLag = lag;
            }
        }
        const float hz = 48000.0f / static_cast<float>(bestLag);
        const float octave = 2.0f * 261.6255653f;
        check(bestCorrelation > 0.5f, "brds_plucked must be periodic on note 60");
        check(hz > octave * 0.96f && hz < octave * 1.04f,
              "brds_plucked must sound one octave above note 60");
    }

    // Dos golpes seguidos caen en cuerdas distintas (round robin): la primera
    // sigue sonando a 523 Hz mientras la segunda suena a 2093 Hz (nota 84).
    {
        constexpr std::size_t kTotal = 6656;
        const auto render = [&](float secondPitchCv, bool secondStrike, std::array<float, kTotal>& buffer) {
            auto m = createWave1Module(spec::ModuleId::brds_plucked);
            check(m != nullptr, "brds_plucked adapter must exist");
            m->prepare(48000.0, 64);
            m->reset();
            m->setParam(spec::ParamId::brds_plucked_timbre, 100.0f);
            m->setParam(spec::ParamId::brds_plucked_color, 40.0f);
            PortBus in[4]{};
            PortBus out[1]{};
            for (std::size_t block = 0; block < kTotal / kSubBlockSize; ++block)
            {
                const std::size_t base = block * kSubBlockSize;
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                {
                    const std::size_t sample = base + i;
                    in[0].data[0][i] = (sample >= 2048) ? secondPitchCv : 0.0f;
                    in[3].data[0][i] =
                        (sample == 0 || (secondStrike && sample == 2048)) ? 1.0f : 0.0f;
                }
                m->process(ctx, in, out);
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    buffer[base + i] = out[0].data[0][i];
            }
        };
        // Magnitud de una frecuencia concreta (Goertzel) sobre 2048 muestras.
        const auto tone = [&](const std::array<float, kTotal>& buffer, double freq) {
            constexpr double kPi = 3.14159265358979323846;
            const double step = 2.0 * kPi * freq / 48000.0;
            double real = 0.0;
            double imag = 0.0;
            for (std::size_t i = 0; i < 2048; ++i)
            {
                real += buffer[4608 + i] * std::cos(step * static_cast<double>(i));
                imag -= buffer[4608 + i] * std::sin(step * static_cast<double>(i));
            }
            return 2.0 * std::sqrt(real * real + imag * imag) / 2048.0;
        };

        std::array<float, kTotal> firstOnly{};
        std::array<float, kTotal> both{};
        render(0.0f, false, firstOnly);
        render(2.0f, true, both);
        const double firstAt523 = tone(firstOnly, 523.2511306);
        const double overlap523 = tone(both, 523.2511306);
        const double overlap2093 = tone(both, 2093.0045224);
        check(firstAt523 > 0.01, "brds_plucked must ring at 523 Hz on note 60");
        check(overlap523 > firstAt523 * 0.8, "a second strike must leave the first string ringing");
        check(overlap2093 > firstAt523 * 0.5, "the second strike must sound on a second string");
    }

    // Campana: el golpe excita once parciales inarmonicos y decaen.
    {
        auto m = createWave1Module(spec::ModuleId::brds_struckbell);
        check(m != nullptr, "brds_struckbell adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::brds_struckbell_timbre, 0.0f);
        PortBus in[4]{}; PortBus out[1]{};
        fill(in[3], 1.0f);
        m->process(ctx, in, out);
        check(peak(out[0]) > 0.02f, "brds_struckbell must ring after STRIKE");
        fill(in[3], 0.0f);
        for (int block = 0; block < 600; ++block) m->process(ctx, in, out);
        check(peak(out[0]) < 0.02f, "brds_struckbell must fall silent");
    }

    // Reverb estereo: deja cola despues de que la entrada se calle.
    {
        auto m = createWave1Module(spec::ModuleId::rngs_reverb);
        check(m != nullptr, "rngs_reverb adapter must exist");
        m->prepare(48000.0, 64);
        m->reset();
        m->setParam(spec::ParamId::rngs_reverb_amount, 1.0f);
        m->setParam(spec::ParamId::rngs_reverb_time, 0.8f);
        m->setParam(spec::ParamId::rngs_reverb_gain, 0.8f);
        PortBus in[2]{}; PortBus out[2]{};
        fill(in[0], 1.0f); fill(in[1], 1.0f);
        m->process(ctx, in, out);
        check(std::isfinite(out[0].data[0][0]) && std::isfinite(out[1].data[0][0]),
              "rngs_reverb must stay finite");
        fill(in[0], 0.0f); fill(in[1], 0.0f);
        float tail = 0.0f;
        for (int block = 0; block < 64; ++block)
        {
            m->process(ctx, in, out);
            tail = std::max(tail, std::max(peak(out[0]), peak(out[1])));
        }
        check(tail > 1.0e-4f, "rngs_reverb must leave a tail");
    }

    // Feedback FM: suena con timbre alto, el lazo enriquece el espectro y se
    // mantiene finito en notas agudas (donde Braids baja el indice solo).
    {
        struct Measure
        {
            float peak;
            float roughness;
            bool finite;
        };
        const auto measure = [&](float timbre, float pitchCv) -> Measure {
            auto m = createWave1Module(spec::ModuleId::brds_feedbackfm);
            check(m != nullptr, "brds_feedbackfm adapter must exist");
            m->prepare(48000.0, 64);
            m->reset();
            m->setParam(spec::ParamId::brds_feedbackfm_timbre, timbre);
            PortBus in[3]{}; PortBus out[1]{};
            fill(in[0], pitchCv);
            double difference = 0.0;
            double energy = 0.0;
            float previous = 0.0f;
            float peak = 0.0f;
            bool finite = true;
            for (int block = 0; block < 64; ++block)
            {
                m->process(ctx, in, out);
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float v = out[0].data[0][i];
                    if (!std::isfinite(v)) finite = false;
                    peak = std::max(peak, std::abs(v));
                    difference += std::abs(v - previous);
                    energy += std::abs(v);
                    previous = v;
                }
            }
            return { peak, static_cast<float>(difference / (energy + 1.0e-9)), finite };
        };

        const Measure clean = measure(0.0f, 0.0f);
        const Measure driven = measure(110.0f, 0.0f);
        check(driven.peak > 0.2f, "brds_feedbackfm must sound at high timbre");
        check(driven.roughness > clean.roughness * 1.5f,
              "brds_feedbackfm feedback must add harmonic content");
        const Measure high = measure(110.0f, 5.0f);
        check(high.finite && high.peak > 0.05f, "brds_feedbackfm must stay finite on high notes");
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

// ---------------------------------------------------------------- Oleada 28 ---

namespace {

double wave28ToneEnergy(const std::vector<float>& samples, double hz, double sampleRate)
{
    const double w = 6.283185307179586 * hz / sampleRate;
    const double c = 2.0 * std::cos(w);
    double s1 = 0.0;
    double s2 = 0.0;
    for (const float value : samples)
    {
        const double s0 = static_cast<double>(value) + c * s1 - s2;
        s2 = s1;
        s1 = s0;
    }
    const double power = s1 * s1 + s2 * s2 - c * s1 * s2;
    return std::sqrt(std::max(power, 0.0)) / static_cast<double>(std::max<std::size_t>(samples.size(), 1));
}

double wave28CrossingHz(const std::vector<float>& samples, double sampleRate)
{
    double mean = 0.0;
    for (const float value : samples) mean += value;
    mean /= static_cast<double>(std::max<std::size_t>(samples.size(), 1));
    std::size_t crossings = 0;
    bool positive = false;
    for (const float value : samples)
    {
        const bool now = (static_cast<double>(value) - mean) > 0.0;
        if (now != positive) { ++crossings; positive = now; }
    }
    return static_cast<double>(crossings) * 0.5 * sampleRate / static_cast<double>(std::max<std::size_t>(samples.size(), 1));
}

std::vector<float> wave28Tail(const std::vector<float>& samples, std::size_t skip)
{
    if (samples.size() <= skip) return samples;
    return std::vector<float>(samples.begin() + static_cast<std::ptrdiff_t>(skip), samples.end());
}

struct PlaitsGatePulse
{
    std::uint32_t start;
    std::uint32_t length;
};

std::vector<float> wave28RenderPlaits(int model, double note, float harmonics, float timbre,
                                      float morph, float lpgDecay, std::uint32_t blocks,
                                      const std::vector<PlaitsGatePulse>& pulses)
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    auto module = createWave1Module(spec::ModuleId::mi_plaits);
    check(module != nullptr, "mi_plaits adapter must exist");
    module->prepare(48000.0, 64);
    module->reset();
    module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(model));
    module->setParam(spec::ParamId::mi_plaits_harmonics, harmonics);
    module->setParam(spec::ParamId::mi_plaits_timbre, timbre);
    module->setParam(spec::ParamId::mi_plaits_morph, morph);
    module->setParam(spec::ParamId::mi_plaits_lpg_decay, lpgDecay);

    PortBus in[8]{};
    PortBus out[4]{};
    std::vector<float> data;
    data.reserve(static_cast<std::size_t>(blocks) * kSubBlockSize);
    for (std::uint32_t block = 0; block < blocks; ++block)
    {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const std::uint32_t sample = block * kSubBlockSize + i;
            bool gate = false;
            for (const PlaitsGatePulse& pulse : pulses)
                gate = gate || (sample >= pulse.start && sample < pulse.start + pulse.length);
            in[0].data[0][i] = static_cast<float>((note - 60.0) / 12.0);
            in[1].data[0][i] = gate ? 1.0f : 0.0f;
        }
        module->process(ctx, in, out);
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i) data.push_back(out[0].data[0][i]);
    }
    return data;
}

double wave28Rms(const std::vector<float>& samples, std::size_t begin, std::size_t end)
{
    if (begin >= samples.size()) return 0.0;
    end = std::min(end, samples.size());
    if (end <= begin) return 0.0;
    double sum = 0.0;
    for (std::size_t i = begin; i < end; ++i) sum += static_cast<double>(samples[i]) * samples[i];
    return std::sqrt(sum / static_cast<double>(end - begin));
}

std::size_t wave28Edges(const std::vector<float>& samples)
{
    std::size_t edges = 0;
    bool high = false;
    for (const float value : samples)
    {
        if (value > 0.5f && !high) ++edges;
        high = value > 0.5f;
    }
    return edges;
}

// ---------------------------------------------------------------- mi_grids ---

// A 120 BPM el reloj interno de Grids da 16 pasos por segundo: 3000 muestras
// por paso a 48 kHz y 32 pasos por compas.
constexpr std::size_t kGridsTickSamples = 3000;
constexpr std::size_t kGridsBarSteps = 32;

// El knob 0..127 pasa a byte (255/127) y la tabla se indexa por x >> 6, asi que
// estos valores caen justo en la linea entera de cada nodo; el ultimo eje se
// satura en 255, donde ya no queda fraccion hacia el nodo siguiente.
float gridsAxisKnob(int index)
{
    if (index >= 4) return 127.0f;
    return (64.0f * static_cast<float>(index) + 0.5f) * (127.0f / 255.0f);
}

int gridsByte(float knob)
{
    return static_cast<int>(std::clamp(knob * (255.0f / 127.0f), 0.0f, 255.0f));
}

// grids/pattern_generator.cc ReadDrumMap: mezcla bilineal (avrlib U8Mix) de los
// cuatro nodos que rodean (x, y). Reimplementada aqui para contrastar la salida
// del modulo contra la tabla de patrones.
int gridsTableLevel(int x, int y, int track, int step)
{
    const int i = x >> 6;
    const int j = y >> 6;
    const int xf = (x << 2) & 0xFF;
    const int yf = (y << 2) & 0xFF;
    const int offset = track * 32 + step;
    const auto mix = [](int a, int b, int balance) {
        return (a * (255 - balance) + b * balance) >> 8;
    };
    const int a = grids::kGridsDrumMap[i][j][offset];
    const int b = grids::kGridsDrumMap[i + 1][j][offset];
    const int c = grids::kGridsDrumMap[i][j + 1][offset];
    const int d = grids::kGridsDrumMap[i + 1][j + 1][offset];
    return mix(mix(a, b, xf), mix(c, d, xf), yf);
}

struct GridsRun
{
    std::array<std::vector<float>, 4> channels{}; // gate_1..3 y accent_out
};

// Renderiza mi_grids con su reloj interno y, opcionalmente, con reset alto
// durante `resetSamples` muestras a partir de `resetAt`.
GridsRun runGrids(float x, float y, float chaos, const std::array<float, 3>& density,
                  std::uint32_t blocks,
                  std::size_t resetAt = static_cast<std::size_t>(-1),
                  std::size_t resetSamples = 0)
{
    auto module = createWave1Module(abd::axmod::spec::ModuleId::mi_grids);
    check(module != nullptr, "mi_grids adapter must exist");
    module->prepare(48000.0, 64);
    module->reset();
    module->setParam(abd::axmod::spec::ParamId::mi_grids_x, x);
    module->setParam(abd::axmod::spec::ParamId::mi_grids_y, y);
    module->setParam(abd::axmod::spec::ParamId::mi_grids_chaos, chaos);
    module->setParam(abd::axmod::spec::ParamId::mi_grids_dens_1, density[0]);
    module->setParam(abd::axmod::spec::ParamId::mi_grids_dens_2, density[1]);
    module->setParam(abd::axmod::spec::ParamId::mi_grids_dens_3, density[2]);

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    PortBus in[8]{};
    PortBus out[4]{};

    GridsRun run;
    for (std::uint32_t block = 0; block < blocks; ++block)
    {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const std::size_t sample = static_cast<std::size_t>(block) * kSubBlockSize + i;
            in[0].data[0][i] = 0.0f; // sin reloj externo: manda el interno
            const bool reset = sample >= resetAt && sample < resetAt + resetSamples;
            in[1].data[0][i] = reset ? 1.0f : 0.0f;
        }
        module->process(ctx, in, out);
        for (std::uint32_t channel = 0; channel < 4; ++channel)
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                run.channels[channel].push_back(out[channel].data[0][i]);
    }
    return run;
}

// Pasos que dispara cada pista. Los ticks caen a 3000 muestras, pero la fase se
// acumula en coma flotante, asi que el flanco se redondea al paso mas cercano.
std::array<std::array<bool, kGridsBarSteps>, 3> gridsFiredSteps(const GridsRun& run)
{
    std::array<std::array<bool, kGridsBarSteps>, 3> fired{};
    for (std::size_t track = 0; track < 3; ++track)
    {
        const std::vector<float>& samples = run.channels[track];
        for (std::size_t i = 0; i < samples.size(); ++i)
        {
            if (samples[i] <= 0.5f) continue;
            if (i > 0 && samples[i - 1] > 0.5f) continue;
            const std::size_t step = (i + kGridsTickSamples / 2) / kGridsTickSamples;
            if (step < kGridsBarSteps) fired[track][step] = true;
        }
    }
    return fired;
}

} // namespace

void testWave28ModulesRuntimeFinite()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    const spec::ModuleId ids[] = { spec::ModuleId::mi_plaits, spec::ModuleId::mi_marbles,
                                   spec::ModuleId::mi_tides, spec::ModuleId::mi_warps,
                                   spec::ModuleId::mi_ripples, spec::ModuleId::mi_grids };

    for (const spec::ModuleId id : ids)
    {
        auto module = createWave1Module(id);
        check(module != nullptr, "wave28 adapter must exist");
        module->prepare(48000.0, 64);
        PortBus in[8]{};
        PortBus out[4]{};
        std::vector<float> firstRun;
        for (int pass = 0; pass < 2; ++pass)
        {
            module->reset();
            std::vector<float> captured;
            for (std::uint32_t block = 0; block < 64; ++block)
            {
                for (std::uint32_t p = 0; p < 8; ++p)
                {
                    for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    {
                        const std::uint32_t t = block * kSubBlockSize + i;
                        in[p].data[0][i] = (p % 3u == 1u)
                            ? ((t % 240u) < 8u ? 1.0f : 0.0f)
                            : static_cast<float>(0.4 * std::sin(6.2831853 * static_cast<double>(t)
                                * (1.0 + static_cast<double>(p)) / 48000.0));
                    }
                }
                module->process(ctx, in, out);
                for (std::uint32_t o = 0; o < 4; ++o)
                {
                    for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    {
                        check(std::isfinite(out[o].data[0][i]), "wave28 output must stay finite");
                        check(std::abs(out[o].data[0][i]) <= 8.0f, "wave28 output must stay bounded");
                        if (o == 0) captured.push_back(out[o].data[0][i]);
                    }
                }
            }
            if (pass == 0) firstRun = captured;
            else check(firstRun == captured, "wave28 reset must be deterministic");
        }
    }
}

void testPlaitsModelTuning()
{
    struct TonalModel
    {
        int model;
        double pitchFactor;   // altura del motor respecto a la nota MIDI
        float harmonics;
        float timbre;
        float morph;
        bool strikeWindow;    // el motor decae: medir justo tras el disparo
        bool finePitch;       // ventana corta: solo se comprueba la octava
    };

    // La referencia fija estas relaciones: PD toca a la mitad de la nota,
    // FM dos octavas abajo y el tercer parche de seis operadores lleva un
    // carrier a 0.5. El resto suena a la nota. Quedan fuera 6 y 7 (sus
    // registros/arp no exponen la fundamental con knobs fijos), 11 (grano),
    // 14 (acorde polifonico sin fundamental unica), 15 (habla), 17 (ruido),
    // 18 (particulas) y 21-23 (percision, cubiertos por su propia prueba).
    static const TonalModel tonal[] = {
        { 0, 1.0, 64.0f, 80.0f, 64.0f, false, true },
        { 1, 1.0, 64.0f, 20.0f, 64.0f, true, true },
        { 2, 1.0, 64.0f, 20.0f, 64.0f, false, true },
        { 3, 0.5, 64.0f, 20.0f, 64.0f, true, true },
        { 4, 1.0, 64.0f, 20.0f, 64.0f, true, true },
        { 5, 1.0, 64.0f, 80.0f, 64.0f, false, true },
        { 8, 1.0, 64.0f, 80.0f, 0.0f, false, true },
        { 9, 1.0, 64.0f, 80.0f, 64.0f, false, true },
        { 10, 1.0, 64.0f, 80.0f, 64.0f, true, true },
        { 12, 1.0, 64.0f, 20.0f, 64.0f, false, true },
        { 13, 1.0, 64.0f, 80.0f, 64.0f, false, true },
        { 16, 1.0, 0.0f, 80.0f, 64.0f, false, true },
        { 19, 1.0, 64.0f, 80.0f, 64.0f, true, false },
        { 20, 1.0, 64.0f, 80.0f, 64.0f, true, false },
    };

    for (const TonalModel& entry : tonal)
    {
        for (int note = 60; note <= 72; note += 12)
        {
            const double f0 = 440.0 * std::pow(2.0, (static_cast<double>(note) - 69.0) / 12.0)
                * entry.pitchFactor;
            const auto samples = wave28RenderPlaits(entry.model, static_cast<double>(note),
                entry.harmonics, entry.timbre, entry.morph, 127.0f, 1500,
                { { 0, 1500 * kSubBlockSize } });
            const std::vector<float> window = entry.strikeWindow
                ? std::vector<float>(samples.begin() + 200, samples.begin() + 3200)
                : wave28Tail(samples, samples.size() / 4);

            const double atPitch = wave28ToneEnergy(window, f0, 48000.0);
            const double sharp = wave28ToneEnergy(window, f0 * 1.259921, 48000.0);
            const double flat = wave28ToneEnergy(window, f0 * 0.793701, 48000.0);
            const double octaveDown = wave28ToneEnergy(window, f0 * 0.5, 48000.0);

            const std::string label = "mi_plaits model " + std::to_string(entry.model)
                + " note " + std::to_string(note);
            check(atPitch > 1.0e-4, (label + " must have energy at the note").c_str());
            // En ventanas de ataque cortas la fuga del Goertzel es mayor: 3x basta
            // para distinguir la octava, y 5x en ventanas largas y estables.
            const double octaveMargin = entry.finePitch ? 5.0 : 3.0;
            check(atPitch > octaveMargin * octaveDown,
                  (label + " must not sound an octave low").c_str());
            if (entry.finePitch)
            {
                check(atPitch > 3.0 * sharp, (label + " must not be tuned sharp").c_str());
                check(atPitch > 3.0 * flat, (label + " must not be tuned flat").c_str());
            }
        }
    }
}

void testPlaitsPercussionRetrigger()
{
    // Un disparo corto con LPG corto debe golpear, apagarse y volver a golpear
    // igual al recibir un segundo trigger 500 ms despues.
    for (int model = 21; model <= 23; ++model)
    {
        const auto samples = wave28RenderPlaits(model, 60.0, 64.0f, 64.0f, 64.0f, 0.0f, 3000,
            { { 0, 8 }, { 24000, 8 } });
        const double firstHit = wave28Rms(samples, 240, 2400);
        const double firstTail = wave28Rms(samples, 14400, 21600);
        const double beforeSecond = wave28Rms(samples, 21600, 24000);
        const double secondHit = wave28Rms(samples, 24240, 26400);
        const std::string label = "mi_plaits percussion model " + std::to_string(model);
        check(firstHit > 1.0e-4, (label + " must produce a hit").c_str());
        check(firstTail < firstHit * 0.05 + 1.0e-6,
              (label + " must decay after the hit").c_str());
        check(beforeSecond < firstHit * 0.05 + 1.0e-6,
              (label + " must be silent before the retrigger").c_str());
        check(secondHit > firstHit * 0.5,
              (label + " must retrigger with the same energy").c_str());
    }
}

void testPlaitsHighNoteResonanceStability()
{
    // Notas extremas con los tres knobs al maximo (resonancia/indice maximos)
    // no deben producir NaN/inf, ni quedarse pegados al limitador de +-2.
    const int notes[] = { 96, 96, 108 };
    const float harmonics[] = { 127.0f, 0.0f, 127.0f };
    for (int model = 0; model < 24; ++model)
    {
        for (int config = 0; config < 3; ++config)
        {
            const auto samples = wave28RenderPlaits(model, static_cast<double>(notes[config]),
                harmonics[config], 127.0f, 127.0f, 127.0f, 1500,
                { { 0, 1500 * kSubBlockSize } });
            const std::string label = "mi_plaits model " + std::to_string(model)
                + " note " + std::to_string(notes[config])
                + " config " + std::to_string(config);
            for (const float value : samples)
            {
                check(std::isfinite(value), (label + " must stay finite").c_str());
                check(std::abs(value) <= 2.0f + 1.0e-4f,
                      (label + " must respect the output clamp").c_str());
            }
            const double early = wave28Rms(samples, samples.size() / 4, samples.size() / 2);
            const double late = wave28Rms(samples, samples.size() * 3 / 4, samples.size());
            check(late <= 1.5, (label + " must not rail the output").c_str());
            check(late <= 3.0 * early + 0.05, (label + " must not grow unbounded").c_str());
        }
    }
}

void testPlaitsPolyphonyLimit()
{
    // El limite de polifonia solo recorta cuantas voces se procesan: en
    // monofonia la salida debe ser identica bit a bit con cualquier limite.
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    ProcessContext ctx{};
    ctx.sampleRate = 47872.34;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    const auto renderChord = [&](std::uint32_t limit, std::uint32_t requested,
                                 std::vector<float>& mono, std::uint32_t& channels) {
        auto module = std::dynamic_pointer_cast<MiPlaitsModule>(
            createWave1Module(spec::ModuleId::mi_plaits));
        check(module != nullptr, "mi_plaits adapter must be a MiPlaitsModule");
        module->prepare(47872.34, 64);
        module->reset();
        // El limite llega por el parametro `voices` del manifiesto.
        module->setParam(spec::ParamId::mi_plaits_voices, static_cast<float>(limit));
        check(module->polyphonyLimit() == limit,
              "mi_plaits voices param must drive the polyphony limit");
        module->setParam(spec::ParamId::mi_plaits_model, 14.0f);
        module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
        module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);

        PortBus in[8]{};
        PortBus out[4]{};
        for (std::uint32_t p = 0; p < 5; ++p) in[p].activeChannels = requested;
        for (std::uint32_t block = 0; block < 64; ++block)
        {
            for (std::uint32_t ch = 0; ch < requested; ++ch)
            {
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                {
                    in[0].data[ch][i] = 0.0f;
                    in[1].data[ch][i] = 1.0f;
                }
            }
            module->process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                mono.push_back(out[0].data[0][i]);
        }
        channels = out[0].activeChannels;
    };

    std::vector<float> monoFull;
    std::vector<float> monoLimited;
    std::uint32_t channelsFull = 0;
    std::uint32_t channelsLimited = 0;
    renderChord(16u, 1u, monoFull, channelsFull);
    renderChord(4u, 1u, monoLimited, channelsLimited);

    check(channelsFull == 1 && channelsLimited == 1,
          "mono mi_plaits must stay mono with a polyphony limit");
    check(monoFull.size() == monoLimited.size(),
          "mono mi_plaits renders must keep the same length");
    bool identical = monoFull.size() == monoLimited.size();
    float maxDiff = 0.0f;
    for (std::size_t i = 0; i < std::min(monoFull.size(), monoLimited.size()); ++i)
    {
        const float diff = std::fabs(monoFull[i] - monoLimited[i]);
        if (diff > maxDiff) maxDiff = diff;
        if (diff != 0.0f) identical = false;
    }
    check(identical, "mono mi_plaits output must be identical with a polyphony limit");
    check(maxDiff == 0.0f, "mono mi_plaits with a polyphony limit must match bit a bit");

    std::vector<float> polyCapped;
    std::uint32_t channelsCapped = 0;
    renderChord(4u, 16u, polyCapped, channelsCapped);
    check(channelsCapped == 4, "polyphony limit must cap the rendered voices");

    std::vector<float> polyFull;
    std::uint32_t channelsAll = 0;
    renderChord(16u, 16u, polyFull, channelsAll);
    // El modelo 14 (Chord) tiene techo de 8 voces: pedir 16 con el parametro a
    // 16 no puede saltarse el techo del motor.
    check(channelsAll == 8, "Chord must cap the rendered voices at its model ceiling");
}

void testPlaitsModelVoiceCeilings()
{
    // Techo de polifonia por modelo (medido con PLAITS_MODEL/PLAITS_CHORD_LIMIT)
    // y comprobacion de que recortar voces no altera el sonido de las que quedan.
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    ProcessContext ctx{};
    ctx.sampleRate = 47872.34;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    // Copia literal de `polyphonyCeilings` en
    // specs/modules/mi_plaits.module.json: si alguien cambia el manifiesto sin
    // volver a medir, este test lo delata.
    const std::array<std::uint32_t, 24> declaredCeilings {
        16u, 16u, 16u, 16u, 16u, 16u, 16u, 16u,
        16u, 16u, 16u, 16u, 16u, 16u, 8u, 16u,
        16u, 16u, 8u, 8u, 8u, 4u, 4u, 16u
    };
    const auto ceilingFor = [&](int model) -> std::uint32_t {
        return declaredCeilings[static_cast<std::size_t>(model)];
    };

    constexpr std::uint32_t kRandomSeed = 0x5eed1234u;
    const auto render = [&](int model, std::uint32_t voicesParam, std::uint32_t requested,
                            std::vector<std::vector<float>>& channels) -> std::uint32_t {
        // `prepare`/`reset` no tocan `stmlib::Random` (global y compartido por
        // todas las instancias); sembrarlo aqui es lo que hace reproducible el
        // ruido de cuerda y caja entre pasadas.
        stmlib::Random::Seed(kRandomSeed);
        auto module = std::dynamic_pointer_cast<MiPlaitsModule>(
            createWave1Module(spec::ModuleId::mi_plaits));
        check(module != nullptr, "mi_plaits adapter must be a MiPlaitsModule");
        module->prepare(47872.34, 64);
        module->reset();
        module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(model));
        module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
        module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);
        module->setParam(spec::ParamId::mi_plaits_voices, static_cast<float>(voicesParam));

        PortBus in[8]{};
        PortBus out[4]{};
        for (std::uint32_t p = 0; p < 5; ++p) in[p].activeChannels = requested;
        channels.assign(requested, {});
        for (std::uint32_t block = 0; block < 24; ++block)
        {
            for (std::uint32_t ch = 0; ch < requested; ++ch)
            {
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                {
                    in[0].data[ch][i] = 0.0f; // nota 60
                    in[1].data[ch][i] = 1.0f; // puerta abierta
                }
            }
            module->process(ctx, in, out);
            for (std::uint32_t ch = 0; ch < out[0].activeChannels; ++ch)
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    channels[ch].push_back(out[0].data[ch][i]);
        }
        return out[0].activeChannels;
    };

    // 1) Con 16 voces pedidas y el parametro a 16, cada motor renderiza hasta su
    // techo y declara ese mismo techo.
    for (int model = 0; model < 24; ++model)
    {
        std::vector<std::vector<float>> audio;
        const std::uint32_t rendered = render(model, 16u, 16u, audio);
        const std::uint32_t expected = ceilingFor(model);
        const std::string label = "mi_plaits model " + std::to_string(model);
        check(MiPlaitsModule::modelVoiceCeiling(static_cast<std::uint32_t>(model)) == expected,
              (label + " must declare its polyphony ceiling").c_str());
        check(rendered == expected, (label + " must render up to its polyphony ceiling").c_str());
    }

    // 2) El techo no cambia el sonido por voz: los canales renderizados son
    // identicos bit a bit a los de un limite explicito igual al techo, y un
    // limite menor tampoco altera las voces que quedan. Esto vale tambien para
    // String (19) y Snare (22): su ruido sale de `stmlib::Random`, un generador
    // global que plaits nunca resiembra, asi que dos pasadas arrancan en puntos
    // distintos de la secuencia y parecian incomparables. El test siembra el
    // generador antes de cada pasada, de modo que los mismos parametros dan
    // siempre el mismo audio y la comparacion bit a bit es valida.
    const auto maxDiffBetween = [](const std::vector<std::vector<float>>& a,
                                   const std::vector<std::vector<float>>& b,
                                   std::uint32_t channels) {
        float worst = 0.0f;
        for (std::uint32_t ch = 0; ch < channels; ++ch)
            for (std::size_t i = 0; i < a[ch].size(); ++i)
                worst = std::max(worst, std::fabs(a[ch][i] - b[ch][i]));
        return worst;
    };

    const int cappedModels[] = { 0, 14, 19, 21, 22 };
    for (const int model : cappedModels)
    {
        const std::uint32_t ceiling = ceilingFor(model);
        std::vector<std::vector<float>> capped;
        std::vector<std::vector<float>> explicitLimit;
        std::vector<std::vector<float>> quarter;
        const std::uint32_t renderedCapped = render(model, 16u, 16u, capped);
        const std::uint32_t renderedExplicit = render(model, ceiling, 16u, explicitLimit);
        const std::uint32_t renderedQuarter = render(model, 4u, 16u, quarter);
        const std::string label = "mi_plaits model " + std::to_string(model);
        check(renderedCapped == ceiling && renderedExplicit == ceiling,
              (label + " must render the ceiling with or without an explicit limit").c_str());
        check(renderedQuarter == std::min<std::uint32_t>(4u, ceiling),
              (label + " must still honour a lower explicit limit").c_str());
        for (std::uint32_t ch = 0; ch < renderedExplicit; ++ch)
            check(capped[ch].size() == explicitLimit[ch].size(),
                  (label + " capped render must keep the same length").c_str());
        // Sin audio real la comparacion bit a bit pasaria por vacia.
        double energy = 0.0;
        for (std::uint32_t ch = 0; ch < renderedExplicit; ++ch)
            for (const float s : capped[ch]) energy += static_cast<double>(s) * s;
        check(energy > 1.0e-6, (label + " must render audio to compare").c_str());
        check(maxDiffBetween(capped, explicitLimit, renderedExplicit) == 0.0f,
              (label + " per-voice output must not change with the ceiling").c_str());
        // Con un limite menor no aplica en los motores con ruido (String 19,
        // Snare 22): `stmlib::Random` es global y avanza una vez por voz y
        // muestra, asi que procesar 4 voces en vez de 8 desplaza la secuencia
        // que reciben las voces que quedan; el motor no cambia, su ruido si.
        // La comparacion del techo si vale para ellos, porque las dos pasadas
        // procesan el mismo numero de voces y consumen la misma secuencia.
        if (model != 19 && model != 22)
            check(maxDiffBetween(quarter, capped, renderedQuarter) == 0.0f,
                  (label + " a lower limit must not alter the remaining voices").c_str());
    }

}

void testPlaitsResampleAliasing()
{
    // El firmware de mi_plaits renderiza a 47 872,34 Hz y remuestrea al rate del
    // host. Por debajo de esa rate el adaptador usa un sinc polifasico; con la
    // interpolacion lineal anterior los armonicos de 22-24 kHz se plegaban a
    // 20-22 kHz casi sin atenuar (medido -0,3..+3,8 dB respecto al armonico que
    // los produce). Esta comprobacion falla si el plegado vuelve a subir.
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    constexpr double kPlaitsRate = 47872.34;
    constexpr double kF0 = 261.6256; // nota 60 con la afinacion del motor
    constexpr int kBlocks = 6000;
    constexpr std::size_t kWindow = 65536;

    const auto renderAt = [](double sr) {
        auto module = std::dynamic_pointer_cast<MiPlaitsModule>(
            createWave1Module(spec::ModuleId::mi_plaits));
        std::vector<float> mono;
        if (!module) return mono;
        module->prepare(sr, static_cast<std::uint32_t>(kSubBlockSize));
        module->reset();
        module->setParam(spec::ParamId::mi_plaits_model, 0.0f);
        module->setParam(spec::ParamId::mi_plaits_harmonics, 127.0f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 127.0f);
        module->setParam(spec::ParamId::mi_plaits_morph, 0.0f);
        module->setParam(spec::ParamId::mi_plaits_lpg_decay, 127.0f);

        ProcessContext ctx{};
        ctx.sampleRate = sr;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
        ctx.bpm = 120.0;
        PortBus in[8]{};
        PortBus out[2]{};
        for (std::uint32_t p = 0; p < 5; ++p) in[p].activeChannels = 1;
        mono.reserve(static_cast<std::size_t>(kBlocks) * kSubBlockSize);
        for (int block = 0; block < kBlocks; ++block)
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
            {
                in[0].data[0][i] = 0.0f;
                in[1].data[0][i] = 1.0f;
            }
            module->process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                mono.push_back(out[0].data[0][i]);
        }
        return mono;
    };

    const auto toneMag = [](const std::vector<float>& x, double hz, double sr,
                            std::size_t begin) {
        constexpr double kTau = 6.283185307179586;
        const double w = kTau * hz / sr;
        double re = 0.0;
        double im = 0.0;
        for (std::size_t n = 0; n < kWindow; ++n)
        {
            const double hann = 0.5 - 0.5 * std::cos(kTau
                * static_cast<double>(n) / static_cast<double>(kWindow - 1));
            const double v = static_cast<double>(x[begin + n]) * hann;
            re += v * std::cos(w * static_cast<double>(n));
            im -= v * std::sin(w * static_cast<double>(n));
        }
        return std::sqrt(re * re + im * im) * (2.0 / static_cast<double>(kWindow));
    };

    const std::vector<float> at44 = renderAt(44100.0);
    const std::vector<float> at96 = renderAt(96000.0);
    check(at44.size() >= kWindow && at96.size() >= kWindow,
          "mi_plaits resample probe must render enough audio");
    const std::size_t begin44 = at44.size() - kWindow;
    const std::size_t begin96 = at96.size() - kWindow;

    // El plegado debe quedar al menos 12 dB por debajo del armonico que lo
    // produce: el sinc lo deja entre -17,8 y -39,6 dB, mientras que la
    // interpolacion lineal se quedaba entre -0,3 y +3,8 dB.
    constexpr double kMaxFoldDb = -12.0;
    int measured = 0;
    double worstFoldDb = -1.0e9;
    double worstRefDb = -1.0e9;
    int worstSrcHz = 0;
    for (int k = 85; k <= 92; ++k)
    {
        const double src = kF0 * static_cast<double>(k);
        if (src < 22000.0 || src >= 24000.0 || src >= kPlaitsRate * 0.5) continue;
        const double alias = 44100.0 - src;
        const double src96 = toneMag(at96, src, 96000.0, begin96);
        const double alias44 = toneMag(at44, alias, 44100.0, begin44);
        const double alias96 = toneMag(at96, alias, 96000.0, begin96);
        check(src96 > 1.0e-6, "mi_plaits must render the 22-24 kHz harmonics");
        const double foldDb = 20.0 * std::log10((alias44 + 1.0e-12) / (src96 + 1.0e-12));
        const double refDb = 20.0 * std::log10((alias96 + 1.0e-12) / (src96 + 1.0e-12));
        if (foldDb > worstFoldDb)
        {
            worstFoldDb = foldDb;
            worstSrcHz = static_cast<int>(src);
        }
        if (refDb > worstRefDb) worstRefDb = refDb;
        ++measured;
    }
    check(measured >= 6, "mi_plaits resample probe must cover the 22-24 kHz band");
    // A 96 kHz el plegado no existe: si la frecuencia de plegado ya tuviera
    // energia ahi, la medida no estaria aislando el aliasing.
    check(worstRefDb < -15.0,
          ("mi_plaits 96 kHz render must be clean at the fold frequencies (worst "
           + std::to_string(static_cast<int>(std::lround(worstRefDb))) + " dB)").c_str());
    check(worstFoldDb < kMaxFoldDb,
          ("mi_plaits 44.1 kHz fold of " + std::to_string(worstSrcHz)
           + " Hz must stay below " + std::to_string(static_cast<int>(kMaxFoldDb))
           + " dB (measured " + std::to_string(static_cast<int>(std::lround(worstFoldDb)))
           + " dB)").c_str());
}

void testWave28DspBehavior()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    const auto render = [&](spec::ModuleId id, auto setup, auto drive, std::uint32_t blocks,
                            std::vector<std::vector<float>>& data) {
        auto module = createWave1Module(id);
        check(module != nullptr, "wave28 adapter must exist");
        module->prepare(48000.0, 64);
        module->reset();
        setup(*module);
        PortBus in[8]{};
        PortBus out[4]{};
        data.assign(4, {});
        for (std::uint32_t block = 0; block < blocks; ++block)
        {
            drive(in, block);
            module->process(ctx, in, out);
            for (std::uint32_t o = 0; o < 4; ++o)
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i) data[o].push_back(out[o].data[0][i]);
        }
    };

    // Plaits: model 0 acierta la fundamental de la nota 60.
    std::vector<std::vector<float>> plaits;
    render(spec::ModuleId::mi_plaits, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_plaits_model, 0.0f);
        m.setParam(spec::ParamId::mi_plaits_timbre, 110.0f);
        m.setParam(spec::ParamId::mi_plaits_lpg_decay, 127.0f);
    }, [](PortBus* in, std::uint32_t) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[1].data[0][i] = 1.0f;
    }, 3000, plaits);
    const double plaitsHz = wave28CrossingHz(wave28Tail(plaits[0], 8000), 48000.0);
    check(plaitsHz > 245.0 && plaitsHz < 280.0, "mi_plaits model 0 must track the note");

    std::vector<std::vector<float>> plaitsFm;
    render(spec::ModuleId::mi_plaits, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_plaits_model, 1.0f);
        m.setParam(spec::ParamId::mi_plaits_timbre, 110.0f);
        m.setParam(spec::ParamId::mi_plaits_harmonics, 40.0f);
        m.setParam(spec::ParamId::mi_plaits_lpg_decay, 127.0f);
    }, [](PortBus* in, std::uint32_t) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[1].data[0][i] = 1.0f;
    }, 3000, plaitsFm);
    {
        double diff = 0.0, energy = 0.0;
        for (std::size_t i = 8000; i < plaits[0].size(); ++i) {
            const double d = static_cast<double>(plaits[0][i]) - plaitsFm[0][i];
            diff += d * d;
            energy += static_cast<double>(plaits[0][i]) * plaits[0][i];
        }
        check(std::sqrt(diff / (energy + 1e-12)) > 0.3, "mi_plaits models must sound different");
    }

    // Plaits: los 24 modelos deben rendir, mantenerse finitos y sonar.
    const auto plaitsGate = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
            in[1].data[0][i] = ((block * kSubBlockSize + i) % 240u) < 8u ? 1.0f : 0.0f;
    };
    for (int modelIndex = 0; modelIndex < 24; ++modelIndex)
    {
        std::vector<std::vector<float>> modelData;
        render(spec::ModuleId::mi_plaits, [modelIndex](IModuleDsp& m) {
            m.setParam(spec::ParamId::mi_plaits_model, static_cast<float>(modelIndex));
            m.setParam(spec::ParamId::mi_plaits_harmonics, 64.0f);
            m.setParam(spec::ParamId::mi_plaits_timbre, 110.0f);
            m.setParam(spec::ParamId::mi_plaits_morph, 64.0f);
            m.setParam(spec::ParamId::mi_plaits_lpg_decay, 127.0f);
        }, plaitsGate, 400, modelData);
        double modelEnergy = 0.0;
        for (std::size_t i = 0; i < modelData[0].size(); ++i)
        {
            check(std::isfinite(modelData[0][i]) && std::isfinite(modelData[1][i]),
                  "mi_plaits every model must stay finite");
            check(std::abs(modelData[0][i]) <= 8.0f && std::abs(modelData[1][i]) <= 8.0f,
                  "mi_plaits every model must stay bounded");
            modelEnergy += static_cast<double>(modelData[0][i]) * modelData[0][i];
        }
        check(modelEnergy > 1e-6, "mi_plaits every model must produce output");
    }

    // Marbles: spread a cero deja X fija; steps cuantiza a pocos niveles.
    std::vector<std::vector<float>> marbles;
    const auto marbleClock = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
            in[0].data[0][i] = ((block * kSubBlockSize + i) % 240u) < 8u ? 1.0f : 0.0f;
    };
    render(spec::ModuleId::mi_marbles, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_marbles_rate, 0.0f);
        m.setParam(spec::ParamId::mi_marbles_spread, 0.0f);
        m.setParam(spec::ParamId::mi_marbles_deja_vu, 127.0f);
        m.setParam(spec::ParamId::mi_marbles_steps, 32.0f);
    }, marbleClock, 1500, marbles);
    {
        float peak = 0.0f;
        for (std::size_t i = 500; i < marbles[1].size(); ++i) peak = std::max(peak, std::abs(marbles[1][i]));
        check(peak < 0.01f, "mi_marbles with spread at zero must hold one value");
    }

    std::vector<std::vector<float>> marblesSteps;
    render(spec::ModuleId::mi_marbles, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_marbles_spread, 127.0f);
        m.setParam(spec::ParamId::mi_marbles_steps, 127.0f);
    }, marbleClock, 3000, marblesSteps);
    {
        std::vector<int> levels;
        for (std::size_t i = 1000; i < marblesSteps[1].size(); i += 4) {
            const int level = static_cast<int>(std::lround(marblesSteps[1][i] * 1000.0f));
            bool known = false;
            for (const int existing : levels) known = known || existing == level;
            if (!known) levels.push_back(level);
        }
        check(levels.size() >= 2 && levels.size() <= 24, "mi_marbles steps must quantize X");
    }

    // Tides: 2 Hz en Loop, y las tomas invertida y desplazada.
    std::vector<std::vector<float>> tides;
    render(spec::ModuleId::mi_tides, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_tides_mode, 2.0f);
        m.setParam(spec::ParamId::mi_tides_range, 2.0f);
    }, [](PortBus*, std::uint32_t) {}, 6000, tides);
    {
        const double hz = wave28CrossingHz(tides[0], 48000.0);
        check(hz > 1.6 && hz < 2.4, "mi_tides loop must run near 2 Hz");
        for (std::size_t i = 100; i < tides[0].size(); ++i)
            check(std::abs(tides[0][i] + tides[2][i] - 1.0f) < 0.01f, "mi_tides inverted tap must mirror out 1");
    }
    std::vector<std::vector<float>> tidesShift;
    render(spec::ModuleId::mi_tides, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_tides_mode, 2.0f);
        m.setParam(spec::ParamId::mi_tides_range, 2.0f);
        m.setParam(spec::ParamId::mi_tides_shift, 96.0f);
    }, [](PortBus*, std::uint32_t) {}, 6000, tidesShift);
    {
        double diff = 0.0;
        for (std::size_t i = 100; i < tides[3].size(); ++i) diff += std::abs(tides[3][i] - tidesShift[3][i]);
        check(diff / static_cast<double>(tides[3].size()) > 0.05, "mi_tides shift must move out 4");
    }

    // Warps: el anillo produce suma y diferencia; el crossfade deja pasar in 1.
    const auto twoTone = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const double t = static_cast<double>(block * kSubBlockSize + i) / 48000.0;
            in[0].data[0][i] = static_cast<float>(0.5 * std::sin(6.2831853 * 300.0 * t));
            in[1].data[0][i] = static_cast<float>(0.5 * std::sin(6.2831853 * 500.0 * t));
        }
    };
    // Warps ordena XFADE, FOLD, anillo analogico, anillo digital y XOR. Se usa el
    // mismo banco de senos que el comparador de referencia (220 y 330 Hz).
    const auto twoToneLow = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const double t = static_cast<double>(block * kSubBlockSize + i) / 48000.0;
            in[0].data[0][i] = static_cast<float>(0.5 * std::sin(6.2831853 * 220.0 * t));
            in[1].data[0][i] = static_cast<float>(0.5 * std::sin(6.2831853 * 330.0 * t));
        }
    };
    const auto renderWarps = [&](float slot, std::vector<std::vector<float>>& out) {
        render(spec::ModuleId::mi_warps, [slot](IModuleDsp& m) {
            m.setParam(spec::ParamId::mi_warps_algorithm, slot);
        }, twoToneLow, 3000, out);
    };
    std::vector<std::vector<float>> warpsFold;
    std::vector<std::vector<float>> warpsAnalog;
    std::vector<std::vector<float>> warpsDigital;
    renderWarps(1.0f, warpsFold);
    renderWarps(2.0f, warpsAnalog);
    renderWarps(3.0f, warpsDigital);
    {
        const auto tone = [](const std::vector<float>& signal, double hz) {
            return wave28ToneEnergy(wave28Tail(signal, 12000), hz, 48000.0);
        };
        const auto harmonic = [](const std::vector<float>& signal) {
            const std::vector<float> tail = wave28Tail(signal, 12000);
            double odd = 0.0;
            for (int k = 3; k <= 9; k += 2)
                odd += wave28ToneEnergy(tail, 220.0 * k, 48000.0) + wave28ToneEnergy(tail, 330.0 * k, 48000.0);
            return odd;
        };
        std::vector<std::vector<float>> warpsXfade;
        renderWarps(0.0f, warpsXfade);
        // Los dos anillos crean la banda de diferencia (110 Hz); el crossfade no.
        // La banda de suma (550 Hz) solo se exige al digital, que en la referencia
        // tambien la conserva; el analogico la deja 30 dB abajo.
        check(tone(warpsAnalog[0], 110.0) > 10.0 * tone(warpsXfade[0], 110.0),
              "mi_warps analog ring must create the difference tone");
        check(tone(warpsDigital[0], 110.0) > 10.0 * tone(warpsXfade[0], 110.0),
              "mi_warps digital ring must create the difference tone");
        check(tone(warpsDigital[0], 550.0) > 10.0 * tone(warpsXfade[0], 550.0),
              "mi_warps digital ring must create the sum tone");
        check(harmonic(warpsFold[0]) > 10.0 * harmonic(warpsXfade[0]),
              "mi_warps fold must add harmonics");
    }

    // XOR de bits: con las dos entradas identicas y el parametro al maximo el
    // resultado es cero; el comparador anterior daba +-0.8 constante.
    std::vector<std::vector<float>> warpsXor;
    render(spec::ModuleId::mi_warps, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_warps_algorithm, 4.0f);
        m.setParam(spec::ParamId::mi_warps_timbre, 127.0f);
        m.setParam(spec::ParamId::mi_warps_level_1, 100.0f);
        m.setParam(spec::ParamId::mi_warps_level_2, 100.0f);
    }, [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const double t = static_cast<double>(block * kSubBlockSize + i) / 48000.0;
            const float sine = static_cast<float>(0.5 * std::sin(6.2831853 * 330.0 * t));
            in[0].data[0][i] = sine;
            in[1].data[0][i] = sine;
        }
    }, 3000, warpsXor);
    {
        double peak = 0.0;
        for (std::size_t i = 12000; i < warpsXor[0].size(); ++i)
            peak = std::max(peak, static_cast<double>(std::fabs(warpsXor[0][i])));
        check(peak < 1.0e-3, "mi_warps XOR must cancel identical inputs (bitwise xor)");
    }
    std::vector<std::vector<float>> warpsClean;
    render(spec::ModuleId::mi_warps, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_warps_algorithm, 0.0f);
        m.setParam(spec::ParamId::mi_warps_timbre, 0.0f);
        m.setParam(spec::ParamId::mi_warps_level_2, 0.0f);
    }, twoTone, 3000, warpsClean);
    {
        const std::vector<float> tail = wave28Tail(warpsClean[0], 12000);
        const double e200 = wave28ToneEnergy(tail, 200.0, 48000.0);
        const double e300 = wave28ToneEnergy(tail, 300.0, 48000.0);
        check(e300 > 10.0 * e200, "mi_warps crossfade must pass in 1 with level 2 at zero");
    }

    // Ripples: el paso bajo de 4 polos corta mucho mas que el de 2 y abre con el cutoff.
    const auto tone2k = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const double t = static_cast<double>(block * kSubBlockSize + i) / 48000.0;
            in[0].data[0][i] = static_cast<float>(0.5 * std::sin(6.2831853 * 2000.0 * t));
        }
    };
    std::vector<float> reference;
    for (std::size_t i = 0; i < 12000; ++i)
        reference.push_back(static_cast<float>(0.5 * std::sin(6.2831853 * 2000.0 * static_cast<double>(i) / 48000.0)));
    const double referenceEnergy = wave28ToneEnergy(reference, 2000.0, 48000.0);

    std::vector<std::vector<float>> ripplesClosed;
    render(spec::ModuleId::mi_ripples, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_ripples_cutoff, 30.0f);
        m.setParam(spec::ParamId::mi_ripples_resonance, 0.0f);
        m.setParam(spec::ParamId::mi_ripples_drive, 0.0f);
    }, tone2k, 3000, ripplesClosed);
    std::vector<std::vector<float>> ripplesOpen;
    render(spec::ModuleId::mi_ripples, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_ripples_cutoff, 127.0f);
        m.setParam(spec::ParamId::mi_ripples_resonance, 0.0f);
        m.setParam(spec::ParamId::mi_ripples_drive, 0.0f);
    }, tone2k, 3000, ripplesOpen);
    {
        const double e4Closed = wave28ToneEnergy(wave28Tail(ripplesClosed[0], 12000), 2000.0, 48000.0);
        const double e2Closed = wave28ToneEnergy(wave28Tail(ripplesClosed[1], 12000), 2000.0, 48000.0);
        const double e4Open = wave28ToneEnergy(wave28Tail(ripplesOpen[0], 12000), 2000.0, 48000.0);
        check(e4Closed < 0.1 * referenceEnergy, "mi_ripples lp4 must reject a 2 kHz tone at low cutoff");
        check(e2Closed > 5.0 * e4Closed, "mi_ripples lp2 must keep more highs than lp4");
        check(e4Open > 0.3 * referenceEnergy, "mi_ripples lp4 must open with the cutoff");
    }

    // Grids: densidad cero silencia la pista; densidad maxima dispara con el reloj.
    const auto clockDrive = [](PortBus* in, std::uint32_t block) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
            in[0].data[0][i] = ((block * kSubBlockSize + i) % 240u) < 8u ? 1.0f : 0.0f;
    };
    std::vector<std::vector<float>> gridsSilent;
    render(spec::ModuleId::mi_grids, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_grids_dens_1, 0.0f);
        m.setParam(spec::ParamId::mi_grids_dens_2, 0.0f);
        m.setParam(spec::ParamId::mi_grids_dens_3, 0.0f);
    }, clockDrive, 6000, gridsSilent);
    std::vector<std::vector<float>> gridsLoud;
    render(spec::ModuleId::mi_grids, [](IModuleDsp& m) {
        m.setParam(spec::ParamId::mi_grids_dens_1, 127.0f);
    }, clockDrive, 6000, gridsLoud);
    {
        check(wave28Edges(gridsSilent[0]) == 0, "mi_grids with density at zero must stay silent");
        float accent = 0.0f;
        for (const float value : gridsLoud[3]) accent = std::max(accent, value);
        check(accent > 0.0f, "mi_grids must raise the accent output");

        // Reloj externo: una subida cada 240 muestras y cada flanco avanza uno de
        // los 32 pasos del compas. Con densidad maxima el umbral es 0, asi que el
        // modulo debe disparar exactamente en los pasos cuyo nivel no es nulo en
        // el nodo central (x=y=64 -> [2][2]); en particular el bombo cae en las
        // cuatro negras (pasos 0, 8, 16 y 24) y no puede haber pulsos fuera de la
        // rejilla del reloj. La expectativa sale de la tabla y del reloj, no de un
        // numero calibrado a mano.
        constexpr std::size_t kClockPeriod = 240;
        constexpr std::size_t kStepsPerBar = 32;
        constexpr std::size_t kStepsPerBeat = 8; // 32 pasos = 4 negras
        // x_/y_ por defecto del adaptador (64.0) pasan a byte 128, que cae en la
        // esquina [2][2] del mapa con fraccion cero. El nivel se lee con
        // gridsTableLevel para que la mezcla bilineal viva en un solo sitio.
        const int centre = gridsByte(64.0f);
        const std::size_t clockEdges = gridsLoud[0].size() / kClockPeriod;

        std::vector<char> firedAt(clockEdges, 0);
        int onsets = 0;
        int offGrid = 0;
        for (std::size_t i = 0; i < gridsLoud[0].size(); ++i)
        {
            if (gridsLoud[0][i] <= 0.5f) continue;
            if (i > 0 && gridsLoud[0][i - 1] > 0.5f) continue;
            ++onsets;
            const std::size_t phase = i % kClockPeriod;
            if (phase > 1 && phase < kClockPeriod - 1) ++offGrid;
            const std::size_t tick = (i + kClockPeriod / 2) / kClockPeriod;
            if (tick < clockEdges) firedAt[tick] = 1;
        }
        check(offGrid == 0, "mi_grids must follow the external clock, not the internal one");

        int expectedOnsets = 0;
        int missed = 0;
        int unexpected = 0;
        int beats = 0;
        int silentBeats = 0;
        for (std::size_t tick = 0; tick < clockEdges; ++tick)
        {
            const std::size_t step = tick % kStepsPerBar;
            // Densidad 127 -> umbral 0: dispara todo nivel no nulo del nodo.
            const bool expected = gridsTableLevel(centre, centre, 0, static_cast<int>(step)) > 0;
            if (expected) ++expectedOnsets;
            if (expected && !firedAt[tick]) ++missed;
            if (!expected && firedAt[tick]) ++unexpected;
            if (step % kStepsPerBeat == 0)
            {
                ++beats;
                if (!firedAt[tick]) ++silentBeats;
            }
        }
        const std::string summary = "onsets=" + std::to_string(onsets)
            + " expected=" + std::to_string(expectedOnsets)
            + " clock=" + std::to_string(clockEdges)
            + " beats=" + std::to_string(beats);
        const std::string mismatch = "mi_grids must fire exactly the non-zero central kick steps ("
            + summary + ", missed=" + std::to_string(missed)
            + ", unexpected=" + std::to_string(unexpected) + ")";
        check(missed == 0 && unexpected == 0 && onsets == expectedOnsets, mismatch.c_str());
        check(silentBeats == 0, "mi_grids kick at x=y=64 must hit every beat (steps 0/8/16/24)");
    }
}

void testGridsBarPattern()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    // A 120 BPM el reloj interno de Grids avanza a bpm/60*8 = 16 pasos por
    // segundo: 3000 muestras por paso y 32 pasos por compas. x=y=64 cae en el
    // centro del drum_map, el nodo [2][2].
    constexpr std::size_t kStepSamples = 3000;
    constexpr std::size_t kBarSteps = 32;
    constexpr std::uint32_t kBlocks = static_cast<std::uint32_t>(kBarSteps * kStepSamples / kSubBlockSize);

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    auto module = createWave1Module(spec::ModuleId::mi_grids);
    check(module != nullptr, "mi_grids adapter must exist");
    module->prepare(48000.0, 64);
    module->reset();
    module->setParam(spec::ParamId::mi_grids_x, 64.0f);
    module->setParam(spec::ParamId::mi_grids_y, 64.0f);
    module->setParam(spec::ParamId::mi_grids_chaos, 0.0f);
    module->setParam(spec::ParamId::mi_grids_dens_1, 127.0f);
    module->setParam(spec::ParamId::mi_grids_dens_2, 127.0f);
    module->setParam(spec::ParamId::mi_grids_dens_3, 127.0f);

    PortBus in[8]{};
    PortBus out[4]{};
    std::array<std::vector<float>, 3> gates;
    for (std::uint32_t block = 0; block < kBlocks; ++block)
    {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            in[0].data[0][i] = 0.0f; // sin reloj externo: manda el interno
            in[1].data[0][i] = 0.0f; // sin reset
        }
        module->process(ctx, in, out);
        for (std::uint32_t track = 0; track < 3; ++track)
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i) gates[track].push_back(out[track].data[0][i]);
    }

    for (std::uint32_t track = 0; track < 3; ++track)
    {
        std::array<bool, kBarSteps> fired{};
        for (std::size_t i = 0; i < gates[track].size(); ++i)
        {
            if (gates[track][i] <= 0.5f) continue;
            if (i > 0 && gates[track][i - 1] > 0.5f) continue;
            const std::size_t step = (i + kStepSamples / 2) / kStepSamples;
            check(step < kBarSteps, "mi_grids must advance one step per internal tick, not more");
            check(!fired[step], "mi_grids must fire once per step");
            fired[step] = true;
        }

        for (std::size_t step = 0; step < kBarSteps; ++step)
        {
            const int level = static_cast<int>(grids::kGridsDrumMap[2][2][track * kBarSteps + step]);
            // Fraccion cero en x y en y: el mix bilineal solo deja pasar el
            // nivel del nodo, redondeado dos veces hacia abajo por U8Mix.
            const int blended = (level * 255) >> 8;
            const bool expected = ((blended * 255) >> 8) > 0;
            const std::string msg = "mi_grids bar at x=y=64 must follow node_4: track "
                + std::to_string(track) + " step " + std::to_string(step)
                + (expected ? " must fire" : " must stay silent");
            check(fired[step] == expected, msg.c_str());
        }
    }
}

// La ficha promete un mapa 5x5 que progresa: mas densidad hacia X y mas
// sincopa y acentos hacia Y. Aqui se recorre el mapa entero a traves del
// adaptador, con densidad maxima (todo nivel no nulo dispara) y un compas por
// nodo, y se comprueba sobre la salida real de las tres pistas que ningun nodo
// deja una pista vacia y que los golpes nunca bajan al avanzar por ningun eje.
void testGridsMapProgression()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    constexpr int kAxis = 5;
    constexpr std::uint32_t kBarBlocks =
        static_cast<std::uint32_t>(kGridsBarSteps * kGridsTickSamples / kSubBlockSize);
    const std::array<float, 3> full{ 127.0f, 127.0f, 127.0f };

    int hits[kAxis][kAxis][3]{};
    int accents[kAxis][kAxis]{};
    for (int y = 0; y < kAxis; ++y)
    {
        for (int x = 0; x < kAxis; ++x)
        {
            const GridsRun run = runGrids(gridsAxisKnob(x), gridsAxisKnob(y), 0.0f, full, kBarBlocks);
            const auto fired = gridsFiredSteps(run);
            for (int track = 0; track < 3; ++track)
            {
                int count = 0;
                for (const bool step : fired[static_cast<std::size_t>(track)])
                    count += step ? 1 : 0;
                hits[x][y][track] = count;
            }
            // accent_out se mantiene desde el tick hasta el siguiente: se
            // muestrea a mitad de paso, igual que en el nodo suelto.
            for (std::size_t step = 0; step < kGridsBarSteps; ++step)
            {
                const std::size_t at = step * kGridsTickSamples + kGridsTickSamples / 2;
                if (run.channels[3][at] > 0.0f) ++accents[x][y];
            }
        }
    }

    for (int track = 0; track < 3; ++track)
    {
        for (int x = 0; x < kAxis; ++x)
            for (int y = 0; y < kAxis; ++y)
            {
                const std::string msg = "mi_grids node[" + std::to_string(x) + "]["
                    + std::to_string(y) + "] track " + std::to_string(track)
                    + " must fire at least once at full density";
                check(hits[x][y][track] > 0, msg.c_str());
            }

        for (int y = 0; y < kAxis; ++y)
        {
            int previous = 0;
            for (int x = 0; x < kAxis; ++x)
            {
                const int count = hits[x][y][track];
                const std::string msg = "mi_grids track " + std::to_string(track)
                    + " at y=" + std::to_string(y)
                    + " must not lose hits as x grows (" + std::to_string(previous)
                    + " -> " + std::to_string(count) + ")";
                check(count >= previous, msg.c_str());
                previous = count;
            }
        }

        for (int x = 0; x < kAxis; ++x)
        {
            int previous = 0;
            for (int y = 0; y < kAxis; ++y)
            {
                const int count = hits[x][y][track];
                const std::string msg = "mi_grids track " + std::to_string(track)
                    + " at x=" + std::to_string(x)
                    + " must not lose hits as y grows (" + std::to_string(previous)
                    + " -> " + std::to_string(count) + ")";
                check(count >= previous, msg.c_str());
                previous = count;
            }
        }
    }

    // La ficha promete mas acentos hacia Y, y accent_out solo se enciende con
    // niveles por encima de 192: los pasos acentuados del compas, leidos en la
    // salida del modulo, tampoco pueden bajar al avanzar por Y. En X la union
    // crece hasta x=3; en x=4 el bombo acentua negras para no pasar de medio
    // compas, asi que ahi la union puede quedarse un paso por debajo de x=3.
    for (int y = 0; y < kAxis; ++y)
    {
        int previous = 0;
        for (int x = 0; x < kAxis - 1; ++x)
        {
            const int count = accents[x][y];
            const std::string msg = "mi_grids accent_out at y=" + std::to_string(y)
                + " must not lose accented steps as x grows (" + std::to_string(previous)
                + " -> " + std::to_string(count) + ")";
            check(count >= previous, msg.c_str());
            previous = count;
        }
        const std::string last = "mi_grids accent_out at y=" + std::to_string(y)
            + " must keep x=4 within one step of x=3 ("
            + std::to_string(accents[kAxis - 2][y]) + " -> "
            + std::to_string(accents[kAxis - 1][y]) + ")";
        check(accents[kAxis - 1][y] + 1 >= accents[kAxis - 2][y], last.c_str());
    }
    for (int x = 0; x < kAxis; ++x)
    {
        int previous = 0;
        for (int y = 0; y < kAxis; ++y)
        {
            const int count = accents[x][y];
            const std::string msg = "mi_grids accent_out at x=" + std::to_string(x)
                + " must not lose accented steps as y grows (" + std::to_string(previous)
                + " -> " + std::to_string(count) + ")";
            check(count >= previous, msg.c_str());
            previous = count;
        }
    }
}

void testGridsPatternMap()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    constexpr int kAxis = 5;
    // La escalera de acento del charles suma dos posiciones por columna sobre
    // 32 pasos; el techo evita que la mitad del compas quede acentuada.
    constexpr int kHatAccentCeiling = 10;
    // `accent_out` es la union de las tres pistas y tampoco puede llegar a medio
    // compas: 15 de 32 pasos es el techo en los 25 nodos.
    constexpr int kAccentUnionCeiling = 15;
    constexpr std::uint32_t kBarBlocks =
        static_cast<std::uint32_t>(kGridsBarSteps * kGridsTickSamples / kSubBlockSize);

    // --- invariantes de la tabla de patrones ---
    std::array<const std::uint8_t*, kAxis * kAxis> pointers{};
    int levels[kAxis][kAxis][3][kGridsBarSteps]{};
    for (int y = 0; y < kAxis; ++y)
    {
        for (int x = 0; x < kAxis; ++x)
        {
            const std::uint8_t* node = grids::kGridsDrumMap[x][y];
            check(node != nullptr, "every drum-map entry must point at a node");
            pointers[static_cast<std::size_t>(x * kAxis + y)] = node;
            for (int track = 0; track < 3; ++track)
            {
                int audible = 0;
                int accents = 0;
                for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                {
                    const int level = node[track * static_cast<int>(kGridsBarSteps) + step];
                    levels[x][y][track][step] = level;
                    check(level == 0 || level == 12 || level == 96 || level == 190 || level == 255,
                          "mi_grids levels must stay in the documented 0/12/96/190/255 set");
                    if (level > 0) ++audible;
                    if (level > 192) ++accents;
                }
                check(audible > 0, "no drum-map node may leave one of its tracks empty");
                check(accents > 0, "every drum-map track must accent something above 192");
            }
        }
    }

    std::array<const std::uint8_t*, kAxis * kAxis> distinct = pointers;
    std::sort(distinct.begin(), distinct.end());
    check(std::adjacent_find(distinct.begin(), distinct.end()) == distinct.end(),
          "the 25 drum-map entries must be 25 different nodes");

    // X abre la densidad y Y anade sincopa: el numero de pasos que suenan no
    // puede bajar al avanzar en ningun eje.
    for (int track = 0; track < 3; ++track)
    {
        for (int y = 0; y < kAxis; ++y)
        {
            int previous = 0;
            for (int x = 0; x < kAxis; ++x)
            {
                int count = 0;
                for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                    count += levels[x][y][track][step] > 0 ? 1 : 0;
                check(count >= previous, "drum-map density must not fall as x grows");
                previous = count;
            }
        }
        for (int x = 0; x < kAxis; ++x)
        {
            int previous = 0;
            for (int y = 0; y < kAxis; ++y)
            {
                int count = 0;
                for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                    count += levels[x][y][track][step] > 0 ? 1 : 0;
                check(count >= previous, "drum-map density must not fall as y grows");
                previous = count;
            }
        }
    }
    // La capa de acentos del charles solo puede sumar niveles con Y.
    for (int x = 0; x < kAxis; ++x)
        for (int y = 1; y < kAxis; ++y)
            for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                check(levels[x][y][2][step] >= levels[x][y - 1][2][step],
                      "the hat may add accents as y grows, never lose level");

    // Los acentos no pueden quedarse quietos en X: cada columna acentua al
    // menos tanto como la anterior, el bombo suma acentos en todas y el charles
    // acentua mas en el borde denso del mapa.
    for (int track = 0; track < 3; ++track)
    {
        for (int y = 0; y < kAxis; ++y)
        {
            int previous = 0;
            for (int x = 0; x < kAxis; ++x)
            {
                int accents = 0;
                for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                    accents += levels[x][y][track][step] > 192 ? 1 : 0;
                check(accents >= previous, "the accent layer must not thin out as x grows");
                previous = accents;
            }
        }
    }
    const auto accentsIn = [&](int x, int y, int track) {
        int count = 0;
        for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
            count += levels[x][y][track][step] > 192 ? 1 : 0;
        return count;
    };
    // El bombo no depende de Y: su escalera de X es exactamente 2, 4, 6 y 8
    // acentos, y la ultima columna repite 8 porque la celula vuelve a negras.
    const int kickLadder[kAxis] = { 2, 4, 6, 8, 8 };
    for (int x = 0; x < kAxis; ++x)
    {
        for (int y = 0; y < kAxis; ++y)
        {
            const std::string msg = "the kick must accent " + std::to_string(kickLadder[x])
                + " of the 32 steps at x=" + std::to_string(x);
            check(accentsIn(x, y, 0) == kickLadder[x], msg.c_str());
        }
    }
    // Diez pasos es el techo del charles: mas de un tercio del compas acentuado
    // deja `accent_out` alto medio compas y sin distinguir acentos.
    for (int x = 0; x < kAxis; ++x)
    {
        for (int y = 0; y < kAxis; ++y)
        {
            const std::string msg = "the hat must never accent more than ten of the 32 steps (x="
                + std::to_string(x) + " y=" + std::to_string(y) + ")";
            check(accentsIn(x, y, 2) <= kHatAccentCeiling, msg.c_str());
        }
    }
    // En y=0 la escalera de X es la unica capa de acento del charles: tiene que
    // crecer en cada columna (2, 4, 6, 8 y 10 de 32 pasos) sin saturarse.
    {
        int previous = 0;
        for (int x = 0; x < kAxis; ++x)
        {
            const int hat = accentsIn(x, 0, 2);
            check(hat > previous, "the hat accent ladder must grow in every x column");
            previous = hat;
        }
    }
    // Ninguna pista puede perder acentos al avanzar por Y. `accent_out` es la
    // union de las tres, asi que una pista que se apague queda escondida detras
    // de las otras dos; la caja incluso cambia de figura con Y, de modo que sus
    // niveles paso a paso bajan aunque el numero de acentos suba. Por eso la
    // invariante se cuenta por pista (como la escalera del charles), no por la
    // union y no nivel a nivel.
    for (int track = 0; track < 3; ++track)
    {
        for (int x = 0; x < kAxis; ++x)
        {
            int previous = 0;
            for (int y = 0; y < kAxis; ++y)
            {
                const int count = accentsIn(x, y, track);
                const std::string msg = "mi_grids track " + std::to_string(track)
                    + " at x=" + std::to_string(x)
                    + " must not lose accented steps as y grows ("
                    + std::to_string(previous) + " -> " + std::to_string(count) + ")";
                check(count >= previous, msg.c_str());
                previous = count;
            }
        }
    }

    // `accent_out` es la union de las tres pistas: tapa de 4 (12,5 %) a 15 pasos
    // (46,9 %) de 32, asi que ni el nodo mas vacio ni el mas denso llegan a medio
    // compas; el techo se toca en x=4 con y=3 y y=4.
    int unions[kAxis][kAxis]{};
    int unionFloor = static_cast<int>(kGridsBarSteps);
    int unionPeak = 0;
    for (int y = 0; y < kAxis; ++y)
    {
        for (int x = 0; x < kAxis; ++x)
        {
            int unionAccents = 0;
            for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
            {
                const bool accent = levels[x][y][0][step] > 192 || levels[x][y][1][step] > 192
                                    || levels[x][y][2][step] > 192;
                unionAccents += accent ? 1 : 0;
            }
            unions[x][y] = unionAccents;
            const std::string msg = "accent_out at x=" + std::to_string(x) + " y=" + std::to_string(y)
                + " must stay under half a bar (" + std::to_string(unionAccents) + " of 32 steps)";
            check(unionAccents <= kAccentUnionCeiling, msg.c_str());
            unionFloor = std::min(unionFloor, unionAccents);
            unionPeak = std::max(unionPeak, unionAccents);
        }
    }
    check(unionFloor == 4, "the emptiest node must accent exactly four of the 32 steps (12.5 %)");
    check(unionPeak == kAccentUnionCeiling, "the densest node must reach the union ceiling (46.9 %)");
    // La union nunca se aclara al avanzar por Y, y en X solo cede un paso en la
    // ultima columna: alli la celula de 4 del bombo se solapa con la escalera
    // del charles.
    for (int x = 0; x < kAxis; ++x)
    {
        for (int y = 1; y < kAxis; ++y)
        {
            const std::string msg = "accent_out must not thin out as y grows (x=" + std::to_string(x)
                + ", " + std::to_string(unions[x][y - 1]) + " -> " + std::to_string(unions[x][y]) + ")";
            check(unions[x][y] >= unions[x][y - 1], msg.c_str());
        }
    }
    for (int y = 0; y < kAxis; ++y)
    {
        for (int x = 1; x < kAxis; ++x)
        {
            const int slack = x == kAxis - 1 ? 1 : 0;
            const std::string msg = "accent_out must not thin out as x grows (y=" + std::to_string(y)
                + ", " + std::to_string(unions[x - 1][y]) + " -> " + std::to_string(unions[x][y]) + ")";
            check(unions[x][y] >= unions[x - 1][y] - slack, msg.c_str());
        }
    }

    // --- barrido de los 25 nodos contra la tabla ---
    // Densidad llena (todo nivel no nulo dispara) y densidad media (solo pasan
    // los golpes y acentos; los fantasmas de 12 y las notas de 96 no).
    const float densities[] = { 127.0f, 64.0f };
    for (int y = 0; y < kAxis; ++y)
    {
        for (int x = 0; x < kAxis; ++x)
        {
            const float knobX = gridsAxisKnob(x);
            const float knobY = gridsAxisKnob(y);
            const int byteX = gridsByte(knobX);
            const int byteY = gridsByte(knobY);
            for (const float density : densities)
            {
                const GridsRun run = runGrids(knobX, knobY, 0.0f,
                                              { density, density, density }, kBarBlocks);
                const auto fired = gridsFiredSteps(run);
                const int threshold = 255 - gridsByte(density);
                for (int track = 0; track < 3; ++track)
                {
                    for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
                    {
                        const bool expected = gridsTableLevel(byteX, byteY, track, step) > threshold;
                        const std::string msg = "mi_grids node[" + std::to_string(x) + "]["
                            + std::to_string(y) + "] track " + std::to_string(track)
                            + " step " + std::to_string(step)
                            + (expected ? " must fire" : " must stay silent");
                        check(fired[static_cast<std::size_t>(track)][static_cast<std::size_t>(step)] == expected,
                              msg.c_str());
                    }
                }
            }
        }
    }
}

void testGridsDensityChaosAndReset()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    constexpr std::uint32_t kBarBlocks =
        static_cast<std::uint32_t>(kGridsBarSteps * kGridsTickSamples / kSubBlockSize);

    // Densidad independiente por pista: en el nodo x=4 sobreviven fantasmas de
    // 32avo que a densidad 64 no pasan el umbral, mientras la pista 3 sigue
    // disparando con la suya. Subir la densidad de la 1 no toca a la 3.
    {
        const float knobX = gridsAxisKnob(4);
        const float knobY = gridsAxisKnob(0);
        const int byteX = gridsByte(knobX);
        const int byteY = gridsByte(knobY);
        const GridsRun quiet = runGrids(knobX, knobY, 0.0f, { 64.0f, 0.0f, 127.0f }, kBarBlocks);
        const auto quietFired = gridsFiredSteps(quiet);
        int suppressed = 0;
        for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
        {
            const bool kick = gridsTableLevel(byteX, byteY, 0, step) > 127;
            check(quietFired[0][static_cast<std::size_t>(step)] == kick,
                  "a density of 64 must gate only the ghosts of its own track");
            check(!quietFired[1][static_cast<std::size_t>(step)],
                  "a density at zero must silence only its own track");
            check(quietFired[2][static_cast<std::size_t>(step)] ==
                      (gridsTableLevel(byteX, byteY, 2, step) > 0),
                  "the hat must keep firing with its own density at full");
            if (gridsTableLevel(byteX, byteY, 0, step) > 0 && !kick) ++suppressed;
        }
        check(suppressed > 0, "the sweep node must have ghost steps below the density threshold");

        const GridsRun loud = runGrids(knobX, knobY, 0.0f, { 127.0f, 0.0f, 127.0f }, kBarBlocks);
        const auto loudFired = gridsFiredSteps(loud);
        int added = 0;
        for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
        {
            check(!loudFired[1][static_cast<std::size_t>(step)],
                  "track 2 must stay silent while its own density is at zero");
            check(loudFired[2][static_cast<std::size_t>(step)] == quietFired[2][static_cast<std::size_t>(step)],
                  "raising one density must not change another track");
            if (loudFired[0][static_cast<std::size_t>(step)] && !quietFired[0][static_cast<std::size_t>(step)])
                ++added;
        }
        check(added == suppressed, "full density must restore exactly the ghost steps of its track");
    }

    // chaos>0 es determinista: misma semilla, misma perturbacion por compas; y
    // con densidad media si cambia el patron respecto de chaos=0.
    {
        const float knobX = gridsAxisKnob(4);
        const float knobY = gridsAxisKnob(4);
        const std::array<float, 3> half{ 16.0f, 16.0f, 16.0f };
        const GridsRun chaosA = runGrids(knobX, knobY, 127.0f, half, kBarBlocks);
        const GridsRun chaosB = runGrids(knobX, knobY, 127.0f, half, kBarBlocks);
        check(chaosA.channels == chaosB.channels,
              "chaos must be deterministic for the same parameters");
        const GridsRun steady = runGrids(knobX, knobY, 0.0f, half, kBarBlocks);
        check(!(steady.channels == chaosA.channels),
              "chaos must change the pattern once the density is not extreme");
    }

    // Reset transparente: no dispara nada por si mismo, vacia las compuertas y
    // el acento, y deja el compas listo para volver a empezar en el siguiente
    // pulso, exactamente como el clock.Reset() de grids.cc.
    {
        const float knobX = gridsAxisKnob(2);
        const float knobY = gridsAxisKnob(0);
        const std::array<float, 3> full{ 127.0f, 127.0f, 127.0f };
        const std::size_t resetAt = 8 * kGridsTickSamples + 700; // a mitad del paso 8
        const GridsRun withReset = runGrids(knobX, knobY, 0.0f, full, 2 * kBarBlocks, resetAt, 64);
        for (std::size_t i = resetAt; i < resetAt + kGridsTickSamples - 400 && i < withReset.channels[0].size(); ++i)
        {
            for (std::size_t track = 0; track < 3; ++track)
                check(withReset.channels[track][i] <= 0.5f, "reset must not fire a step on its own");
            check(withReset.channels[3][i] == 0.0f, "reset must clear the accent output");
        }

        const auto freshFired = gridsFiredSteps(runGrids(knobX, knobY, 0.0f, full, kBarBlocks));
        std::array<std::array<bool, kGridsBarSteps>, 3> restarted{};
        for (std::size_t track = 0; track < 3; ++track)
        {
            const std::vector<float>& samples = withReset.channels[track];
            for (std::size_t i = resetAt; i < samples.size(); ++i)
            {
                if (samples[i] <= 0.5f) continue;
                if (i > 0 && samples[i - 1] > 0.5f) continue;
                const std::size_t index = (i - resetAt + kGridsTickSamples / 2) / kGridsTickSamples;
                if (index == 0 || index > kGridsBarSteps) continue;
                restarted[track][index - 1] = true;
            }
        }
        check(restarted == freshFired, "reset must make the pattern start over from step 0");
    }

    // accent_out solo sube con niveles por encima de 192 y se limpia en cada
    // tick: en el borde denso de X el bombo alterna acentos de 255 con golpes
    // de 190 que no deben llegar al umbral.
    {
        const int byteX = gridsByte(gridsAxisKnob(4));
        const int byteY = gridsByte(gridsAxisKnob(0));
        const GridsRun run = runGrids(gridsAxisKnob(4), gridsAxisKnob(0), 0.0f,
                                      { 127.0f, 0.0f, 0.0f }, kBarBlocks);
        const auto fired = gridsFiredSteps(run);
        int accented = 0;
        int plainHits = 0;
        for (int step = 0; step < static_cast<int>(kGridsBarSteps); ++step)
        {
            // La compuerta dura 3 ms, asi que se mide en el flanco; el acento
            // se mantiene hasta el tick siguiente y se mide a mitad de paso.
            const std::size_t at = static_cast<std::size_t>(step) * kGridsTickSamples
                + kGridsTickSamples / 2;
            const float accent = run.channels[3][at];
            const bool gate = fired[0][static_cast<std::size_t>(step)];
            const int level = gridsTableLevel(byteX, byteY, 0, step);
            const std::string msg = "accent_out at step " + std::to_string(step)
                + (level > 192 ? " must follow the accent level"
                               : " must stay cleared when the tick has no accent");
            if (level > 192)
            {
                check(gate, msg.c_str());
                check(accent > 0.9f && accent <= 1.0f, msg.c_str());
                ++accented;
            }
            else
            {
                check(accent == 0.0f, msg.c_str());
                // Los golpes de 190 llegan como 188 tras el redondeo doble de
                // U8Mix: por encima de un fantasma y por debajo de 192.
                if (level > 12 && level <= 192) ++plainHits;
            }
        }
        // En x=4 el bombo acentua negras (8 de 32 pasos): con celdas de 2 llegaba
        // a 12 y la union de accent_out pasaba de medio compas.
        check(accented == 8, "the dense edge of X must accent exactly eight kick steps");
        check(plainHits > 0, "190-level hits must not reach the accent threshold");
    }
}

void testModuleBypassGraph()
{
    ModularSession session;
    session.prepare(48000.0, 64);

    // audio_in (1) -> vcf (2, cutoff muy bajo) -> audio_out (3)
    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {1, spec::ModuleId::audio_in},
        {2, spec::ModuleId::vcf},
        {3, spec::ModuleId::audio_out},
    };
    const std::vector<GraphWireSpec> wires{
        {1, 0, 2, 0, false},
        {2, 0, 3, 0, false},
        {2, 0, 3, 1, false},
    };
    const std::vector<SessionParamInit> params{
        {2, spec::ParamId::vcf_cutoff, 60.0f},
        {2, spec::ParamId::vcf_resonance, 0.0f},
    };

    std::array<float, 64> inL{};
    std::array<float, 64> inR{};
    for (std::size_t i = 0; i < inL.size(); ++i)
        inL[i] = 0.4f * std::sin(6.2831853f * 4000.0f * static_cast<float>(i) / 48000.0f);

    std::array<float, 64> outL{};
    std::array<float, 64> outR{};

    // 1) Sin bypass: el filtro a 60 Hz atenua fuertemente la senal de 4 kHz.
    check(session.applyGraph(modules, wires, params, 1, 3), "active filter graph must build");
    session.beginAudioCallback();
    session.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 64);
    session.endAudioCallback();
    float peakFiltered = 0.0f;
    for (std::size_t i = 16; i < 64; ++i) peakFiltered = std::max(peakFiltered, std::abs(outL[i]));

    // 2) Con bypass en el filtro (key 2): la senal de 4 kHz pasa intacta sin filtrar.
    check(session.applyGraph(modules, wires, params, 1, 3, {}, {}, {}, {2}), "bypassed filter graph must build");
    session.beginAudioCallback();
    session.processBlock(inL.data(), inR.data(), outL.data(), outR.data(), 64);
    session.endAudioCallback();
    float peakBypassed = 0.0f;
    for (std::size_t i = 16; i < 64; ++i) peakBypassed = std::max(peakBypassed, std::abs(outL[i]));

    check(peakBypassed > peakFiltered * 3.0f, "bypassed filter must pass high-frequency signal through");
    check(peakBypassed > 0.25f, "bypassed filter must preserve input amplitude");

    // 3) C ABI abdm_builder_set_bypassed sobre generador sin entradas -> silencio.
    abdm_init_engine(48000.0);
    abdm_reset_graph_builder();
    check(abdm_builder_add_module(10, static_cast<std::uint32_t>(spec::ModuleId::vco)) == 1, "add vco");
    check(abdm_builder_add_module(11, static_cast<std::uint32_t>(spec::ModuleId::audio_out)) == 1, "add out");
    check(abdm_builder_add_wire(10, 0, 11, 0, 0) == 1, "wire L");
    check(abdm_builder_add_wire(10, 0, 11, 1, 0) == 1, "wire R");
    check(abdm_builder_set_bypassed(10, 1) == 1, "bypass vco via C ABI");
    check(abdm_builder_commit(0, 11) == 1, "commit bypassed vco");
    abdm_process_audio(nullptr, nullptr, outL.data(), outR.data(), 64);
    float peakGenBypassed = 0.0f;
    for (std::size_t i = 0; i < 64; ++i) peakGenBypassed = std::max(peakGenBypassed, std::abs(outL[i]));
    check(peakGenBypassed < 1e-6f, "bypassed generator with 0 inputs must output silence");
}

void testWave29PolyModules()
{
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

    PolyMergeModule merge;
    merge.prepare(48000.0, 64);
    merge.setParam(spec::ParamId::poly_merge_channels, 4.0f);
    PortBus mergeIn[16]{};
    PortBus mergeOut[1]{};
    for (int ch = 0; ch < 4; ++ch)
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
            mergeIn[ch].data[0][i] = 0.25f * static_cast<float>(ch + 1);
    merge.process(ctx, mergeIn, mergeOut);
    check(mergeOut[0].activeChannels == 4, "poly_merge must output 4 active channels");
    check(std::abs(mergeOut[0].data[2][0] - 0.75f) < 1e-5f, "poly_merge ch2 must match input 3");

    PolySplitModule split;
    split.prepare(48000.0, 64);
    PortBus splitOut[16]{};
    split.process(ctx, mergeOut, splitOut);
    check(std::abs(splitOut[1].data[0][0] - 0.50f) < 1e-5f, "poly_split out_2 must match ch1");
    check(std::abs(splitOut[5].data[0][0]) < 1e-6f, "poly_split inactive channel must be 0");

    PolySumModule sum;
    sum.prepare(48000.0, 64);
    sum.setParam(spec::ParamId::poly_sum_norm, 0.0f);
    sum.setParam(spec::ParamId::poly_sum_level, 1.0f);
    PortBus sumOut[1]{};
    sum.process(ctx, mergeOut, sumOut);
    check(std::abs(sumOut[0].data[0][0] - 0.625f) < 1e-5f, "poly_sum 1/N must average active channels");

    PolySpreadModule spread;
    spread.prepare(48000.0, 64);
    spread.setParam(spec::ParamId::poly_spread_spread, 0.2f);
    spread.setParam(spec::ParamId::poly_spread_channels, 3.0f);
    spread.setParam(spec::ParamId::poly_spread_mode, 0.0f);
    PortBus spreadIn[2]{};
    for (std::size_t i = 0; i < kSubBlockSize; ++i) spreadIn[0].data[0][i] = 1.0f;
    PortBus spreadOut[1]{};
    spread.process(ctx, spreadIn, spreadOut);
    check(spreadOut[0].activeChannels == 3, "poly_spread forced 3 channels");
    check(std::abs(spreadOut[0].data[0][0] - 0.8f) < 1e-5f, "poly_spread ch0");
    check(std::abs(spreadOut[0].data[1][0] - 1.0f) < 1e-5f, "poly_spread ch1");
    check(std::abs(spreadOut[0].data[2][0] - 1.2f) < 1e-5f, "poly_spread ch2");
}

void testCpuMeterTelemetry()
{
    abdm_init_engine(48000.0);
    abdm_set_cpu_meter_enabled(1);
    std::array<float, 128> outL{};
    std::array<float, 128> outR{};
    abdm_process_audio(nullptr, nullptr, outL.data(), outR.data(), 128);

    std::array<std::uint32_t, 32> keys{};
    std::array<float, 32> pcts{};
    const int count = abdm_read_node_cpu(keys.data(), pcts.data(), static_cast<int>(keys.size()));
    const float total = abdm_get_total_cpu_pct();
    check(count > 0, "CPU meter must report active graph nodes when enabled");
    check(std::isfinite(total) && total >= 0.0f, "total CPU pct must be finite and non-negative");
    for (int i = 0; i < count; ++i)
    {
        check(keys[static_cast<std::size_t>(i)] != 0, "CPU node key must be non-zero");
        check(std::isfinite(pcts[static_cast<std::size_t>(i)]) && pcts[static_cast<std::size_t>(i)] >= 0.0f,
              "node CPU pct must be finite and non-negative");
    }
    abdm_set_cpu_meter_enabled(0);
    check(abdm_read_node_cpu(keys.data(), pcts.data(), static_cast<int>(keys.size())) == 0,
          "CPU meter must clear node stats when disabled");
}

void testUserSamplerModule()
{
    abdm_init_engine(48000.0);
    abdm_reset_graph_builder();
    check(abdm_builder_add_module(20, static_cast<std::uint32_t>(spec::ModuleId::user_sampler)) == 1, "add user_sampler");
    check(abdm_builder_add_module(21, static_cast<std::uint32_t>(spec::ModuleId::audio_out)) == 1, "add audio_out");
    check(abdm_builder_add_wire(20, 0, 21, 0, 0) == 1, "wire L");
    check(abdm_builder_add_wire(20, 1, 21, 1, 0) == 1, "wire R");
    check(abdm_builder_commit(0, 21) == 1, "commit user_sampler graph");

    std::array<float, 32> sampL{};
    std::array<float, 32> sampR{};
    sampL.fill(0.5f);
    sampR.fill(-0.25f);
    check(abdm_set_module_sample(20, sampL.data(), sampR.data(), 32, 48000.0) == 1, "load sample via C ABI");

    UserSamplerModule direct;
    direct.prepare(48000.0, 64);
    UserSampleData data{};
    data.sampleRate = 48000.0;
    data.left.assign(sampL.begin(), sampL.end());
    data.right.assign(sampR.begin(), sampR.end());
    direct.setSamplePointer(&data);

    PortBus in[3]{};
    PortBus out[3]{};
    in[0].data[0][0] = 0.0f;
    in[1].data[0][0] = 1.0f;
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = 16;
    direct.process(ctx, in, out);
    check(std::abs(out[0].data[0][0] - 0.5f) < 1e-5f, "user_sampler must play loaded left sample");
    check(std::abs(out[1].data[0][0] + 0.25f) < 1e-5f, "user_sampler must play loaded right sample");
    in[1].data[0][0] = 0.0f;
    direct.process(ctx, in, out);
    direct.process(ctx, in, out);
    check(out[2].data[0][0] > 0.5f, "user_sampler must emit end pulse after finishing sample");
}

#include "Modules/Wave31AnalysisModules.h"

void testTunerAndCvMeterModules()
{
    using namespace abd::axmod::dsp;
    // Tuner: feed 440 Hz sine at 48 kHz -> expects MIDI 69, ~0 cents, thru passthrough
    TunerModule tuner;
    tuner.prepare(48000.0, 256);
    PortBus inBus{};
    PortBus outBus{};
    double phase = 0.0;
    const double inc = 2.0 * 3.14159265358979323846 * 440.0 / 48000.0;
    for (int block = 0; block < 10; ++block)
    {
        for (int i = 0; i < 256; ++i)
        {
            inBus.data[0][i] = static_cast<float>(0.5 * std::sin(phase));
            phase += inc;
        }
        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = 256;
        tuner.process(ctx, &inBus, &outBus);
    }
    const auto t = tuner.readTelemetry();
    assert(t.active);
    assert(t.midiNote == 69);
    assert(std::abs(t.cents) < 15.0f);
    assert(std::abs(outBus.data[0][0] - inBus.data[0][0]) < 1e-6f);

    // CvMeter: feed ramp [-1.0, +3.0] -> expects min=-1, max=3, pp=4, current=3
    CvMeterModule meter;
    meter.prepare(48000.0, 4);
    PortBus mIn{};
    PortBus mOut{};
    mIn.data[0][0] = -1.0f;
    mIn.data[0][1] = 0.5f;
    mIn.data[0][2] = 2.0f;
    mIn.data[0][3] = 3.0f;
    ProcessContext mCtx{};
    mCtx.sampleRate = 48000.0;
    mCtx.numSamples = 4;
    meter.process(mCtx, &mIn, &mOut);
    const auto mt = meter.readTelemetry();
    assert(std::abs(mt.currentV - 3.0f) < 1e-5f);
    assert(std::abs(mt.minV - (-1.0f)) < 1e-5f);
    assert(std::abs(mt.maxV - 3.0f) < 1e-5f);
    assert(std::abs(mt.peakToPeakV - 4.0f) < 1e-5f);
    assert(std::abs(mOut.data[0][3] - 3.0f) < 1e-6f);
}

// ---------------------------------------------------------------------------
// #23 Mod-Env: los CV de tiempo escalan el envelope en octavas (2^cv) y
// sustain_cv se suma al nivel. Se mide en el render con umbrales relativos al
// nivel sostenido (subida a 0.9, decay del pico a mitad de recorrido, release a
// la mitad del nivel) y se comparan los ratios contra la referencia sin CV.
// ---------------------------------------------------------------------------
struct AdsrRenderTimes
{
    double attackSec{0.0};
    double decaySec{0.0};
    double releaseSec{0.0};
    float sustainLevel{0.0f};
};

AdsrRenderTimes renderAdsrTimes(float attackCv, float decayCv, float sustainCv, float releaseCv)
{
    AdsrModule env;
    env.prepare(48000.0, kSubBlockSize);
    env.setParam(spec::ParamId::adsr_attack, 0.05f);
    env.setParam(spec::ParamId::adsr_decay, 0.10f);
    env.setParam(spec::ParamId::adsr_sustain, 0.5f);
    env.setParam(spec::ParamId::adsr_release, 0.20f);

    PortBus in[6]{};
    PortBus out[2]{};
    for (auto& bus : in) bus.activeChannels = 1;
    out[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
    {
        in[2].data[0][i] = attackCv;
        in[3].data[0][i] = decayCv;
        in[4].data[0][i] = sustainCv;
        in[5].data[0][i] = releaseCv;
    }
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = kSubBlockSize;

    std::vector<float> levels;
    levels.reserve(96000);
    auto render = [&](bool gate, std::uint32_t samples) {
        for (std::uint32_t done = 0; done < samples; done += kSubBlockSize)
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = gate ? 1.0f : 0.0f;
            env.process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i) levels.push_back(out[0].data[0][i]);
        }
    };

    constexpr std::uint32_t kHold = 48000;  // 1 s con la puerta abierta
    constexpr std::uint32_t kTail = 24000;  // 0,5 s cerrando la puerta
    render(true, kHold);
    const std::size_t holdEnd = levels.size();

    float peak = 0.0f;
    std::size_t peakIdx = 0;
    for (std::size_t i = 0; i < holdEnd; ++i)
    {
        if (levels[i] > peak)
        {
            peak = levels[i];
            peakIdx = i;
        }
    }
    const float sustainLevel = levels[holdEnd - 1];

    std::size_t attackIdx = holdEnd;
    for (std::size_t i = 0; i < holdEnd; ++i)
    {
        if (levels[i] >= 0.9f)
        {
            attackIdx = i;
            break;
        }
    }
    // Decay: del pico al punto medio entre pico y sustain. El umbral relativo
    // mantiene la medida valida aunque sustain_cv suba o baje el nivel final.
    const float decayTarget = sustainLevel + 0.5f * (peak - sustainLevel);
    std::size_t decayIdx = holdEnd;
    for (std::size_t i = peakIdx; i < holdEnd; ++i)
    {
        if (levels[i] <= decayTarget)
        {
            decayIdx = i;
            break;
        }
    }
    check(attackIdx < holdEnd && decayIdx < holdEnd,
          "adsr: no se alcanzan los umbrales de ataque/decay");

    AdsrRenderTimes times;
    times.attackSec = static_cast<double>(attackIdx) / 48000.0;
    times.decaySec = static_cast<double>(decayIdx - peakIdx) / 48000.0;
    times.sustainLevel = sustainLevel;

    // Release: tiempo hasta caer a la mitad del nivel sostenido.
    const std::size_t releaseStart = levels.size();
    render(false, kTail);
    const float releaseRef = levels[releaseStart - 1] * 0.5f;
    std::size_t releaseIdx = levels.size();
    for (std::size_t i = releaseStart; i < levels.size(); ++i)
    {
        if (levels[i] <= releaseRef)
        {
            releaseIdx = i;
            break;
        }
    }
    check(releaseIdx < levels.size(), "adsr: no baja a la mitad en el release");
    times.releaseSec = static_cast<double>(releaseIdx - releaseStart) / 48000.0;
    return times;
}

// El pin AM del G1 llega al vco por `amp_cv`: la ganancia es 1 + CV acotada a 0..2,
// asi que -0.5 deja el nivel a la mitad y -1 lo silencia.
void testVcoAmpCvScalesOutput()
{
    auto vco = createWave1Module(spec::ModuleId::vco);
    check(vco != nullptr, "vco amp_cv harness constructs");
    vco->setParam(spec::ParamId::vco_waveform, 2.0f); // saw
    vco->setParam(spec::ParamId::vco_coarse, -12.0f);
    vco->prepare(48000.0, static_cast<std::uint32_t>(kSubBlockSize));
    vco->reset();

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    PortBus inputs[5]{};
    PortBus outputs[2]{};

    const auto rmsFor = [&](float ampCv) {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i) inputs[4].data[0][i] = ampCv;
        vco->reset();
        vco->process(ctx, inputs, outputs);
        double sumSq = 0.0;
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            const float s = outputs[0].data[0][i];
            sumSq += static_cast<double>(s) * static_cast<double>(s);
        }
        return static_cast<float>(std::sqrt(sumSq / kSubBlockSize));
    };

    const float base = rmsFor(0.0f);
    check(base > 0.01f, "vco amp_cv test needs a non-silent baseline");
    const float half = rmsFor(-0.5f);
    const float boosted = rmsFor(1.0f);
    const float muted = rmsFor(-1.0f);
    std::cout << "VCO_AMP half " << half / base << " boost " << boosted / base
              << " mute " << muted / base << "\n";
    check(std::abs(half / base - 0.5f) < 0.03f, "amp_cv -0.5 must halve the vco level");
    check(std::abs(boosted / base - 2.0f) < 0.05f, "amp_cv +1 must double the vco level");
    check(muted < base * 0.01f, "amp_cv -1 must mute the vco");
}

// setTimes debe dejar exactamente las mismas pendientes que los setters
// individuales, tanto en el ADSREnvelope normal como en el modo MS2000.
void testAdsrSetTimesParity()
{
    for (bool hardwareMS2000 : {false, true})
    {
        abd::synth::ADSREnvelope individual;
        abd::synth::ADSREnvelope batched;
        for (abd::synth::ADSREnvelope* env : {&individual, &batched})
        {
            env->prepare(48000.0);
            env->setHardwareMS2000Mode(hardwareMS2000);
        }

        individual.setAttack(0.22f);
        individual.setDecay(0.41f);
        individual.setSustain(0.63f);
        individual.setRelease(0.37f);
        batched.setTimes(0.22f, 0.41f, 0.63f, 0.37f);

        individual.noteOn(0.8f);
        batched.noteOn(0.8f);
        bool same = true;
        for (int i = 0; i < 12000; ++i)
            same = same && individual.getNextSample() == batched.getNextSample();

        individual.noteOff();
        batched.noteOff();
        for (int i = 0; i < 12000; ++i)
            same = same && individual.getNextSample() == batched.getNextSample();

        check(same, hardwareMS2000
            ? "setTimes reproduce el ADSREnvelope MS2000 bit a bit"
            : "setTimes reproduce el ADSREnvelope normal bit a bit");
    }
}

void testAdsrTimeCvScaling()
{
    const double kTolerance = 0.1; // 10 %: cuantizacion de bloque y umbrales
    const AdsrRenderTimes base = renderAdsrTimes(0.0f, 0.0f, 0.0f, 0.0f);
    check(base.attackSec > 0.015 && base.decaySec > 0.005 && base.releaseSec > 0.02,
          "adsr: la referencia sin CV no mide tiempos utiles");
    check(std::abs(base.sustainLevel - 0.5f) < 0.05f, "adsr: el sustain base no cae a 0.5");

    const AdsrRenderTimes attackUp = renderAdsrTimes(1.0f, 0.0f, 0.0f, 0.0f);
    const AdsrRenderTimes attackDown = renderAdsrTimes(-1.0f, 0.0f, 0.0f, 0.0f);
    const double attackDouble = attackUp.attackSec / base.attackSec;
    const double attackHalf = attackDown.attackSec / base.attackSec;
    check(std::abs(attackDouble - 2.0) < kTolerance * 2.0, "adsr: attack_cv +1 no dobla el ataque");
    check(std::abs(attackHalf - 0.5) < kTolerance * 0.5, "adsr: attack_cv -1 no parte el ataque a la mitad");

    const AdsrRenderTimes decayUp = renderAdsrTimes(0.0f, 1.0f, 0.0f, 0.0f);
    const AdsrRenderTimes decayDown = renderAdsrTimes(0.0f, -1.0f, 0.0f, 0.0f);
    const double decayDouble = decayUp.decaySec / base.decaySec;
    const double decayHalf = decayDown.decaySec / base.decaySec;
    check(std::abs(decayDouble - 2.0) < kTolerance * 2.0, "adsr: decay_cv +1 no dobla el decay");
    check(std::abs(decayHalf - 0.5) < kTolerance * 0.5, "adsr: decay_cv -1 no parte el decay a la mitad");

    const AdsrRenderTimes releaseUp = renderAdsrTimes(0.0f, 0.0f, 0.0f, 1.0f);
    const AdsrRenderTimes releaseDown = renderAdsrTimes(0.0f, 0.0f, 0.0f, -1.0f);
    const double releaseDouble = releaseUp.releaseSec / base.releaseSec;
    const double releaseHalf = releaseDown.releaseSec / base.releaseSec;
    check(std::abs(releaseDouble - 2.0) < kTolerance * 2.0, "adsr: release_cv +1 no dobla el release");
    check(std::abs(releaseHalf - 0.5) < kTolerance * 0.5, "adsr: release_cv -1 no parte el release a la mitad");

    const AdsrRenderTimes sustainUp = renderAdsrTimes(0.0f, 0.0f, 0.2f, 0.0f);
    const AdsrRenderTimes sustainDown = renderAdsrTimes(0.0f, 0.0f, -0.2f, 0.0f);
    check(std::abs(sustainUp.sustainLevel - 0.7f) < 0.05f, "adsr: sustain_cv +0.2 no suma al nivel");
    check(std::abs(sustainDown.sustainLevel - 0.3f) < 0.05f, "adsr: sustain_cv -0.2 no resta al nivel");

    // El nivel resultante se recorta a 0..1: 0.5 + 0.8 no llega a 1.3 y 0.5 - 0.8 no baja de 0.
    const AdsrRenderTimes sustainClampUp = renderAdsrTimes(0.0f, 0.0f, 0.8f, 0.0f);
    const AdsrRenderTimes sustainClampDown = renderAdsrTimes(0.0f, 0.0f, -0.8f, 0.0f);
    check(std::abs(sustainClampUp.sustainLevel - 1.0f) < 0.02f,
          "adsr: sustain_cv +0.8 no se recorta a 1.0");
    check(std::abs(sustainClampDown.sustainLevel) < 0.02f,
          "adsr: sustain_cv -0.8 no se recorta a 0.0");

    std::cout << "ADSR_CV attack x" << attackDouble << "/" << attackHalf
              << " decay x" << decayDouble << "/" << decayHalf
              << " release x" << releaseDouble << "/" << releaseHalf
              << " sustain " << sustainUp.sustainLevel << "/" << sustainDown.sustainLevel
              << " clamp " << sustainClampUp.sustainLevel << "/" << sustainClampDown.sustainLevel << "\n";
}

// El mando y el CV conviven: mover un parametro a mitad de nota no debe
// recalcular la envolvente sin la modulacion. Se mide en el render.
void testAdsrKnobDoesNotOverrideCv()
{
    PortBus in[6]{};
    PortBus out[2]{};
    for (auto& bus : in) bus.activeChannels = 1;
    out[0].activeChannels = 1;
    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = kSubBlockSize;

    auto render = [&](AdsrModule& env, bool gate, std::uint32_t samples) {
        for (std::uint32_t done = 0; done < samples; done += kSubBlockSize)
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = gate ? 1.0f : 0.0f;
            env.process(ctx, in, out);
        }
    };
    auto level = [&]() { return out[0].data[0][kSubBlockSize - 1]; };
    auto attackSamples = [&](AdsrModule& env) -> long {
        for (long n = 0; n < 96000; n += static_cast<long>(kSubBlockSize))
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[0].data[0][i] = 1.0f;
            env.process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                if (out[0].data[0][i] >= 0.9f) return n + static_cast<long>(i);
        }
        return -1;
    };

    AdsrModule env;
    env.prepare(48000.0, kSubBlockSize);
    env.setParam(spec::ParamId::adsr_attack, 0.05f);
    env.setParam(spec::ParamId::adsr_decay, 0.10f);
    env.setParam(spec::ParamId::adsr_sustain, 0.5f);
    env.setParam(spec::ParamId::adsr_release, 0.20f);
    for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[4].data[0][i] = 0.2f; // sustain_cv

    render(env, true, 24000);
    const float withCv = level();
    check(std::abs(withCv - 0.7f) < 0.02f, "adsr: sustain_cv +0.2 no suma al nivel antes de mover el mando");

    env.setParam(spec::ParamId::adsr_sustain, 0.6f); // el mando se mueve a mitad de nota
    render(env, true, 12000);
    const float moved = level();
    check(std::abs(moved - 0.8f) < 0.02f, "adsr: mover el mando de sustain pisa el sustain_cv (esperado 0.6 + 0.2)");

    env.setParam(spec::ParamId::adsr_sustain, 1.0f);
    render(env, true, 12000);
    check(std::abs(level() - 1.0f) < 0.02f, "adsr: el nivel no se recorta a 1 tras mover el mando");

    // Ataque: con attack_cv a +1 y el mando ya movido a 0.2 s, el tiempo debe ser el doble
    // del mismo mando sin CV (la referencia se mide con el mismo render).
    for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[2].data[0][i] = 0.0f; // attack_cv 0
    AdsrModule ref;
    ref.prepare(48000.0, kSubBlockSize);
    ref.setParam(spec::ParamId::adsr_attack, 0.2f);
    render(ref, false, kSubBlockSize); // puerta baja antes del primer disparo
    const long refSamples = attackSamples(ref);

    render(env, false, 48000); // release hasta idle
    env.setParam(spec::ParamId::adsr_attack, 0.2f);
    for (std::uint32_t i = 0; i < kSubBlockSize; ++i) in[2].data[0][i] = 1.0f; // attack_cv +1
    const long cvSamples = attackSamples(env);
    check(refSamples > 0 && cvSamples > 0, "adsr: no se mide el ataque tras mover el mando");
    const double ratio = static_cast<double>(cvSamples) / static_cast<double>(refSamples);
    check(std::abs(ratio - 2.0) < 0.2, "adsr: attack_cv +1 deja de doblar tras mover el mando");

    std::cout << "ADSR_KNOB sustain " << withCv << "/" << moved << " attack x" << ratio << "\n";
}

void testBlockGDriveResetAndMixCv()
{
    ProcessContext ctx; ctx.sampleRate = 48000.0; ctx.numSamples = 16; ctx.transportPlaying = true;

    // analog_overdrive.drive_cv suma al knob con clamp [0,1] por muestra.
    AnalogOverdriveModule overdriveA; AnalogOverdriveModule overdriveB; AnalogOverdriveModule overdriveC;
    for (auto* m : {&overdriveA, &overdriveB, &overdriveC}) { m->prepare(48000.0, 16); m->reset(); }
    for (auto* m : {&overdriveA, &overdriveB, &overdriveC}) {
        m->setParam(spec::ParamId::analog_overdrive_drive, 0.1f);
        m->setParam(spec::ParamId::analog_overdrive_mix, 1.0f);
        m->setParam(spec::ParamId::analog_overdrive_symmetry, 0.5f);
        m->setParam(spec::ParamId::analog_overdrive_tone, 1.0f);
    }
    std::array<PortBus, 2> overdriveInA{}; std::array<PortBus, 2> overdriveInB{}; std::array<PortBus, 2> overdriveInC{};
    PortBus overdriveOutA{}; PortBus overdriveOutB{}; PortBus overdriveOutC{};
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        const float in = (i & 1u) ? 0.2f : -0.2f;
        overdriveInA[0].data[0][i] = in; overdriveInB[0].data[0][i] = in; overdriveInC[0].data[0][i] = in;
        overdriveInB[1].data[0][i] = 0.4f; overdriveInC[1].data[0][i] = 4.0f; // C clampa drive total a 1
    }
    overdriveA.process(ctx, overdriveInA.data(), &overdriveOutA);
    overdriveB.process(ctx, overdriveInB.data(), &overdriveOutB);
    overdriveC.process(ctx, overdriveInC.data(), &overdriveOutC);
    bool driveCvChanged = false;
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        check(std::isfinite(overdriveOutB.data[0][i]), "analog_overdrive.drive_cv output finite");
        driveCvChanged = driveCvChanged || std::abs(overdriveOutA.data[0][i] - overdriveOutB.data[0][i]) > 1e-4f;
    }
    check(driveCvChanged, "analog_overdrive.drive_cv suma drive");

    // clock_sync.reset: flanco de subida reinicia fase/pulso.
    ClockSyncModule clock; clock.prepare(48000.0, 16); clock.reset(); clock.setParam(spec::ParamId::clock_sync_bpm, 120.0f); clock.setParam(spec::ParamId::clock_sync_sync_host, 0.0f);
    PortBus resetIn{}; PortBus clockOut[4]; resetIn.data[0][8] = 1.0f; clock.process(ctx, &resetIn, clockOut);
    check(clockOut[0].data[0][8] == 1.0f, "clock_sync.reset flanco de subida reinicia pulso");

    // ring_mod.mix_cv suma a mix con clamp [0,1] por muestra.
    RingModModule ringA; RingModModule ringB; RingModModule ringC;
    for (auto* m : {&ringA, &ringB, &ringC}) { m->prepare(48000.0, 16); m->reset(); m->setParam(spec::ParamId::ring_mod_mix, 0.2f); }
    std::array<PortBus, 3> ringInA{}; std::array<PortBus, 3> ringInB{}; std::array<PortBus, 3> ringInC{};
    PortBus ringOutA[4]; PortBus ringOutB[4]; PortBus ringOutC[4];
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        ringInA[0].data[0][i] = 0.5f; ringInA[1].data[0][i] = -0.4f;
        ringInB[0].data[0][i] = 0.5f; ringInB[1].data[0][i] = -0.4f; ringInB[2].data[0][i] = 0.5f;
        ringInC[0].data[0][i] = 0.5f; ringInC[1].data[0][i] = -0.4f; ringInC[2].data[0][i] = 4.0f;
    }
    ringA.process(ctx, ringInA.data(), ringOutA); ringB.process(ctx, ringInB.data(), ringOutB); ringC.process(ctx, ringInC.data(), ringOutC);
    bool mixCvChanged = false;
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        check(std::isfinite(ringOutB[0].data[0][i]), "ring_mod.mix_cv output finite");
        mixCvChanged = mixCvChanged || std::abs(ringOutA[0].data[0][i] - ringOutB[0].data[0][i]) > 1e-4f;
    }
    check(mixCvChanged, "ring_mod.mix_cv suma mix");
}

void testBrdsPortModules()
{
    ProcessContext ctx{48000.0, 16, 120.0, false, nullptr};
    const spec::ModuleId ids[] = {
        spec::ModuleId::brds_csaw, spec::ModuleId::brds_vowel, spec::ModuleId::brds_wavetables,
        spec::ModuleId::brds_blown, spec::ModuleId::brds_bowed, spec::ModuleId::brds_fluted,
    };
    for (auto id : ids)
    {
        auto m = createWave1Module(id);
        check(m != nullptr, "brds portable adapter");
        m->prepare(48000.0, 16);
        m->reset();
        PortBus in[12]{};
        PortBus out[12]{};
        float energy = 0.0f;
        for (int chunk = 0; chunk < 48; ++chunk)
        {
            for (int i = 0; i < 16; ++i)
            {
                in[0].data[0][i] = 0.0f;      // pitch
                in[1].data[0][i] = 0.5f;      // timbre
                in[2].data[0][i] = 0.3f;      // color
                in[3].data[0][i] = (chunk == 1 && i == 0) ? 1.0f : 0.0f; // sync/strike
            }
            m->process(ctx, in, out);
            for (int i = 0; i < 16; ++i)
            {
                const float s = out[0].data[0][i];
                check(std::isfinite(s), "brds portable finite");
                energy += std::fabs(s);
            }
        }
        check(energy > 1e-4f, "brds portable musical response");
    }
}

void testWave38MutableModules()
{
    ProcessContext ctx{48000.0, 16, 120.0, false, nullptr};
    auto beads = createWave1Module(spec::ModuleId::mi_beads); check(beads != nullptr, "mi_beads adapter");
    beads->prepare(48000.0, 16); beads->reset();
    PortBus in[12]{}; PortBus out[12]{}; bool musical = false;
    for (int chunk = 0; chunk < 64; ++chunk)
    {
        for (int i = 0; i < 16; ++i) { in[0].data[0][i] = std::sin((chunk * 16 + i) * 0.1f) * 0.4f; in[1].data[0][i] = in[0].data[0][i]; in[2].data[0][i] = (chunk == 1 && i == 0) ? 1.0f : 0.0f; }
        beads->process(ctx, in, out);
        for (int i = 0; i < 16; ++i) { check(std::isfinite(out[0].data[0][i]) && std::isfinite(out[1].data[0][i]), "mi_beads finite"); if (std::fabs(out[0].data[0][i]) + std::fabs(out[1].data[0][i]) > 1e-5f) musical = true; }
    }
    check(musical, "mi_beads musical response");
}
void testWave34MutableModules()
{
    ProcessContext ctx{48000.0, 16, 120.0, false, nullptr};

    auto elements = createWave1Module(spec::ModuleId::mi_elements); check(elements != nullptr, "mi_elements adapter"); elements->prepare(48000.0, 16); elements->reset();
    PortBus elementIn[12]{}; PortBus elementOut[12]{}; bool elementMusical = false;
    for (int chunk = 0; chunk < 48; ++chunk)
    {
        for (int i = 0; i < 16; ++i) { elementIn[1].data[0][i] = chunk == 0 && i == 0 ? 1.0f : 0.0f; elementIn[4].data[0][i] = 0.75f; }
        elements->process(ctx, elementIn, elementOut);
        for (int i = 0; i < 16; ++i) { check(std::isfinite(elementOut[0].data[0][i]) && std::isfinite(elementOut[1].data[0][i]), "mi_elements finite"); if (std::fabs(elementOut[0].data[0][i]) + std::fabs(elementOut[1].data[0][i]) > 1e-5f) elementMusical = true; }
    }
    check(elementMusical, "mi_elements modal response");

    const auto renderFrames = [&](float frame) { auto frames = createWave1Module(spec::ModuleId::mi_frames); frames->prepare(48000.0, 16); frames->reset(); frames->setParam(spec::ParamId::mi_frames_frame, frame); PortBus in[12]{}; PortBus out[12]{}; for (int i = 0; i < 16; ++i) { in[0].data[0][i] = in[1].data[0][i] = in[2].data[0][i] = in[3].data[0][i] = 0.5f; } frames->process(ctx, in, out); for (int ch = 0; ch < 5; ++ch) check(std::isfinite(out[ch].data[0][0]), "mi_frames finite"); return out[0].data[0][0]; };
    const float frameA = renderFrames(0.0f); const float frameB = renderFrames(1.0f); check(frameA > 1e-4f && frameB > 1e-4f, "mi_frames output"); check(std::fabs(frameA - frameB) > 1e-4f, "mi_frames keyframe morph");

    auto edges = createWave1Module(spec::ModuleId::mi_edges); edges->prepare(48000.0, 16); edges->reset(); PortBus edgeIn[12]{}; PortBus edgeOut[12]{}; bool edgeMusical = false; edgeIn[0].activeChannels = 1; edgeIn[0].data[0][0] = 0.5f; edgeIn[1].activeChannels = edgeIn[2].activeChannels = edgeIn[3].activeChannels = 0;
    for (int chunk = 0; chunk < 32; ++chunk) { edges->process(ctx, edgeIn, edgeOut); for (int i = 0; i < 16; ++i) { check(std::isfinite(edgeOut[0].data[0][i]) && std::isfinite(edgeOut[1].data[0][i]), "mi_edges finite"); if (std::fabs(edgeOut[0].data[0][i]) > 1e-4f) edgeMusical = true; } for (int i = 1; i < 16; ++i) edgeIn[0].data[0][i] = 0.0f; }
    check(edgeMusical, "mi_edges chiptune response");

    const auto renderPeaks = [&](int mode) { auto peaks = createWave1Module(spec::ModuleId::mi_peaks); peaks->prepare(48000.0, 16); peaks->reset(); peaks->setParam(spec::ParamId::mi_peaks_mode, static_cast<float>(mode)); PortBus in[12]{}; PortBus out[12]{}; float energy = 0.0f; for (int chunk = 0; chunk < 32; ++chunk) { for (int i = 0; i < 16; ++i) in[0].data[0][i] = in[1].data[0][i] = chunk % 8 < 4 ? 1.0f : 0.0f; peaks->process(ctx, in, out); for (int i = 0; i < 16; ++i) { check(std::isfinite(out[0].data[0][i]) && std::isfinite(out[1].data[0][i]), "mi_peaks finite"); energy += std::fabs(out[0].data[0][i]) + std::fabs(out[1].data[0][i]); } } return energy; };
    check(renderPeaks(0) > 1e-4f, "mi_peaks envelope"); check(renderPeaks(1) > 1e-4f, "mi_peaks LFO"); check(renderPeaks(3) > 1e-4f, "mi_peaks drum");
}

void testSignalProbe()
{
    auto source = std::make_shared<SignalProbeSourceNode>();
    GraphNodeSpec node{1u, spec::ModuleId::vu_scope, 0, 1, source, false};
    auto graph = CompiledGraph::build({node}, {});
    ProcessContext ctx{}; ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize); ctx.sampleRate = 48000.0;
    const AudioIoView audio{nullptr, 0, nullptr, 0};

    check(!graph->readSignalProbe().valid, "signal probe inactive invalid"); check(!graph->signalProbeActive(), "signal probe inactive");
    source->channels = 1; source->value = 0.25f; graph->setSignalProbeTarget(1u, 0, false); check(graph->signalProbeActive(), "signal probe target active");
    graph->processSubBlock(ctx, audio); const auto mono = graph->readSignalProbe();
    check(mono.valid && mono.activeChannels == 1, "signal probe 1 ch"); check(std::abs(mono.value - 0.25f) < 1e-6f && std::abs(mono.peak - 0.25f) < 1e-6f, "signal probe mono value peak");

    source->channels = 4; graph->processSubBlock(ctx, audio); const auto poly = graph->readSignalProbe();
    check(poly.valid && poly.activeChannels == 4, "signal probe POLY N ch"); check(std::abs(poly.peak - 1.0f) < 1e-6f, "signal probe poly peak");
    graph->setSignalProbeTarget(1u, 99, false); graph->processSubBlock(ctx, audio); check(!graph->readSignalProbe().valid, "signal probe invalid port");
    graph->clearTarget(); check(!graph->readSignalProbe().valid && !graph->signalProbeActive(), "signal probe clearTarget");
}

void testWave33MutableModules()
{
    ProcessContext ctx{48000.0, 16, 120.0, false, nullptr};

    auto stages = createWave1Module(spec::ModuleId::mi_stages); check(stages != nullptr, "mi_stages adapter");
    stages->prepare(48000.0, 16); stages->reset(); stages->setParam(spec::ParamId::mi_stages_mode, 1); stages->setParam(spec::ParamId::mi_stages_time, 0);
    PortBus stageIn[12]{}; PortBus stageOut[12]{}; bool heard[6]{}; bool stageMusical = false;
    for (int chunk = 0; chunk < 64; ++chunk)
    {
        for (int i = 0; i < 16; ++i) stageIn[1].data[0][i] = 0.0f; stageIn[1].data[0][0] = chunk == 0 ? 1.0f : 0.0f;
        stages->process(ctx, stageIn, stageOut);
        for (int out = 0; out < 6; ++out) for (int i = 0; i < 16; ++i)
        {
            check(std::isfinite(stageOut[out].data[0][i]), "mi_stages output finite"); if (std::fabs(stageOut[out].data[0][i]) > 1e-4f) { heard[out] = true; stageMusical = true; }
        }
    }
    check(stageMusical, "mi_stages musical response"); for (bool seen : heard) check(seen, "mi_stages segmented outputs");

    const auto renderBlades = [&](float morph) {
        auto filter = createWave1Module(spec::ModuleId::mi_blades); filter->prepare(48000.0, 16); filter->reset(); filter->setParam(spec::ParamId::mi_blades_morph, morph); filter->setParam(spec::ParamId::mi_blades_freq, 72);
        PortBus in[12]{}; PortBus out[12]{}; float energy = 0.0f;
        float phase = 0.0f;
        for (int chunk = 0; chunk < 24; ++chunk)
        {
            for (int i = 0; i < 16; ++i) { in[0].data[0][i] = in[1].data[0][i] = std::sin(phase) * 0.5f; phase += 0.01f; }
            filter->process(ctx, in, out);
            for (int i = 0; i < 16; ++i) { check(std::isfinite(out[0].data[0][i]), "mi_blades output finite"); check(std::isfinite(out[1].data[0][i]), "mi_blades output finite"); energy += std::fabs(out[0].data[0][i]) + std::fabs(out[1].data[0][i]); }
        }
        return energy;
    };
    const float lp = renderBlades(0.0f); const float hp = renderBlades(127.0f); check(lp > 1e-4f && hp > 1e-4f, "mi_blades musical response"); check(std::fabs(lp - hp) > 1e-3f, "mi_blades morph LP BP HP");

    const auto renderStreams = [&](int mode) {
        auto streams = createWave1Module(spec::ModuleId::mi_streams); streams->prepare(48000.0, 16); streams->reset(); streams->setParam(spec::ParamId::mi_streams_mode, static_cast<float>(mode));
        PortBus in[12]{}; PortBus out[12]{}; float energy = 0.0f;
        for (int chunk = 0; chunk < 32; ++chunk)
        {
            for (int i = 0; i < 16; ++i) { in[0].data[0][i] = in[1].data[0][i] = 0.35f; in[2].data[0][i] = in[3].data[0][i] = chunk % 8 < 4 ? 0.8f : 0.0f; }
            streams->process(ctx, in, out);
            for (int i = 0; i < 16; ++i) { check(std::isfinite(out[0].data[0][i]), "mi_streams output finite"); check(std::isfinite(out[1].data[0][i]), "mi_streams output finite"); energy += std::fabs(out[0].data[0][i]) + std::fabs(out[1].data[0][i]); }
        }
        return energy;
    };
    const float envelope = renderStreams(0); const float compressor = renderStreams(3); check(envelope > 1e-4f && compressor > 1e-4f, "mi_streams musical response"); check(std::fabs(envelope - compressor) > 1e-3f, "mi_streams dynamics modes");
}

void testTextParamBuffers()
{
    // Buffer fijo: truncado silencioso y NUL final, sin heap.
    std::array<char, 8> small{};
    ModularSession::copyTextParam(small.data(), small.size(), "1234567890");
    check(std::strcmp(small.data(), "1234567") == 0, "text param trunca al tamano fijo");
    ModularSession::copyTextParam(small.data(), small.size(), nullptr);
    check(small[0] == '\0', "text param sin texto queda vacio");

    std::array<char, ModularSession::kMaxTextParamBytes> big{};
    const std::string longText(3000, 'x');
    ModularSession::copyTextParam(big.data(), big.size(), longText.c_str());
    check(std::strlen(big.data()) == ModularSession::kMaxTextParamBytes - 1, "text param tope de 1024 caracteres");

    ModularSession session{};
    session.prepare(48000.0, 64);
    check(!session.setTextParam(1, spec::TextParamId::none, "x"), "text param rechaza none");
    check(!session.setTextParam(0, static_cast<spec::TextParamId>(1), "x"), "text param rechaza instanceKey 0");
    check(std::strcmp(session.textParam(1, spec::TextParamId::none), "") == 0, "text param vacio por defecto");
    // El catalogo declara un parametro de texto (expr_audio formula): ids validos 1..kTextParams.size().
    check(!session.setTextParam(1, static_cast<spec::TextParamId>(spec::kTextParams.size() + 1), "x"), "text param rechaza id fuera de tabla");
    check(abdm_set_text_param(1, 0, "x") == 0, "ABI rechaza textParamId 0");
    check(abdm_set_text_param(1, static_cast<std::uint16_t>(spec::kTextParams.size() + 1), "x") == 0, "ABI rechaza id fuera de tabla");
    check(abdm_set_text_param(1, 1, nullptr) == 0, "ABI rechaza puntero nulo");

    // Viaje completo: instancia expr_audio viva y texto guardado en el buffer fijo con truncado.
    ModularSession live{};
    live.prepare(48000.0, 16);
    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> exprModules{{1, spec::ModuleId::expr_audio}};
    check(live.applyGraph(exprModules, {}, {}, 0, 0), "expr_audio graph must build");
    check(live.setTextParam(1, spec::TextParamId::expr_audio_formula, "sin(t) * 0.5"), "expr_audio formula acepta texto");
    check(std::strcmp(live.textParam(1, spec::TextParamId::expr_audio_formula), "sin(t) * 0.5") == 0, "formula guardada en el buffer");
    check(live.setTextParam(1, spec::TextParamId::expr_audio_formula, longText.c_str()), "expr_audio formula acepta texto largo");
    check(std::strlen(live.textParam(1, spec::TextParamId::expr_audio_formula)) == ModularSession::kMaxTextParamBytes - 1, "formula truncada a 1024 en el buffer");
    check(!live.setTextParam(1, spec::TextParamId::expr_audio_formula, nullptr), "expr_audio formula rechaza puntero nulo");
}

void testButtercoef3Module()
{
    // Coeficientes de la abstraccion Pd buttercoef3: radio por frecuencia y angulo fijo de pi/3.
    ProcessContext ctx; ctx.sampleRate = 48000.0; ctx.numSamples = 16;
    Buttercoef3Module mod; mod.prepare(48000.0, 16); mod.reset();
    std::array<PortBus, 2> in{}; std::array<PortBus, 6> out{};
    for (auto& bus : in) bus.activeChannels = 1;
    const auto run = [&](float freq, float norm) {
        for (int i = 0; i < 16; ++i) { in[0].data[0][i] = freq; in[1].data[0][i] = norm; }
        mod.process(ctx, in.data(), out.data());
    };

    run(0.0f, 0.0f);
    check(std::fabs(out[2].data[0][0] - 1.0f) < 1.0e-5f, "buttercoef3 freq=0 real1=1");
    check(std::fabs(out[3].data[0][0] - 1.0f) < 1.0e-5f, "buttercoef3 freq=0 real2=1");
    check(std::fabs(out[4].data[0][0]) < 1.0e-5f, "buttercoef3 freq=0 imag2a=0");
    check(std::fabs(out[0].data[0][0]) < 1.0e-5f, "buttercoef3 freq=0 norm1=0");
    check(std::fabs(out[1].data[0][0]) < 1.0e-5f, "buttercoef3 freq=0 norm2=0");

    run(0.25f, 0.5f);
    check(std::fabs(out[2].data[0][0] - 0.4142f) < 1.0e-3f, "buttercoef3 real1 con freq 0.25");
    check(std::fabs(out[3].data[0][0] - 0.5224f) < 1.0e-3f, "buttercoef3 real2 con freq 0.25");
    check(std::fabs(out[4].data[0][0] - 0.4524f) < 1.0e-3f, "buttercoef3 imag2a con freq 0.25");
    check(std::fabs(out[5].data[0][0] + out[4].data[0][0]) < 1.0e-6f, "buttercoef3 imag2b es la conjugada");
    check(std::fabs(out[0].data[0][0] - 0.4142f) < 1.0e-3f, "buttercoef3 norm1 = |gain-real1|");
    check(std::fabs(out[1].data[0][0] - 0.4776f) < 1.0e-3f, "buttercoef3 norm2 = (gain-real2)^2+imag^2");
}

void testExprAudioModule()
{
    // El texto se compila en el setter (hilo de control) y process solo evalua el programa.
    ProcessContext ctx; ctx.sampleRate = 48000.0; ctx.numSamples = 16;
    ExprAudioModule mod; mod.prepare(48000.0, 16); mod.reset();
    std::array<PortBus, 2> in{}; std::array<PortBus, 1> out{};
    in[0].activeChannels = 1; in[1].activeChannels = 1;
    for (int i = 0; i < 16; ++i) { in[0].data[0][i] = 0.4f; in[1].data[0][i] = 0.1f; }
    const auto run = [&]() { mod.process(ctx, in.data(), out.data()); return out[0].data[0][0]; };

    check(std::fabs(run() - 0.4f) < 1.0e-6f, "expr_audio sin formula pasa la entrada");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "$v1");
    check(std::fabs(run() - 0.4f) < 1.0e-6f, "expr_audio $v1 copia la entrada");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "$v2 * 4");
    check(std::fabs(run() - 0.4f) < 1.0e-6f, "expr_audio $v2 lee la segunda entrada");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x2 * 2");
    check(std::fabs(run() - 0.2f) < 1.0e-6f, "expr_audio x2 lee la segunda entrada");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x + in2");
    check(std::fabs(run() - 0.5f) < 1.0e-6f, "expr_audio suma las dos entradas");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x * 0.5");
    check(std::fabs(run() - 0.2f) < 1.0e-6f, "expr_audio x * 0.5 divide la amplitud");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x + 0.25");
    check(std::fabs(run() - 0.65f) < 1.0e-6f, "expr_audio x + 0.25 suma un desplazamiento");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "sin(x) * 2");
    check(std::fabs(run() - 2.0f * std::sin(0.4f)) < 1.0e-5f, "expr_audio usa funciones y parentesis");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x *");
    check(std::fabs(run() - 0.4f) < 1.0e-6f, "expr_audio con formula invalida pasa la entrada");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "1 / (x - x)");
    check(std::fabs(run()) < 1.0e-6f, "expr_audio protege la division por cero");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "(x - x) * q");
    check(std::fabs(run() - 0.4f) < 1.0e-6f, "expr_audio rechaza nombres desconocidos");

    // Dos ediciones seguidas sin bloque entre medias: manda la ultima y no hay mezcla.
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x * 0.5");
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x * 0.25");
    check(std::fabs(run() - 0.1f) < 1.0e-6f, "expr_audio dos ediciones seguidas: manda la ultima");
}

// Sonda de prueba: fija el puntero publicado sin pasar por compile, para forzar el
// caso de reintentos agotados en process. Vive en el espacio de nombres del modulo
// porque es amiga de ExprAudioModule.
namespace abd::axmod::dsp
{
struct ExprAudioTestProbe
{
    static const void* active(const ExprAudioModule& mod) noexcept { return mod.active_.load(std::memory_order_seq_cst); }
    static void storeActive(ExprAudioModule& mod, const void* program) noexcept
    {
        mod.active_.store(static_cast<const ExprAudioModule::Program*>(program), std::memory_order_seq_cst);
    }
};
}

void testExprAudioSwapIsSafe()
{
    // Un hilo de audio lee mientras el control cambia la formula: cada bloque debe dar
    // una de las dos respuestas validas, nunca una mezcla ni el paso directo.
    ProcessContext ctx; ctx.sampleRate = 48000.0; ctx.numSamples = 64;
    ExprAudioModule mod; mod.prepare(48000.0, 64); mod.reset();
    std::array<PortBus, 2> in{};
    in[0].activeChannels = 1; in[1].activeChannels = 1;
    for (auto& v : in[0].data[0]) v = 0.4f;
    for (auto& v : in[1].data[0]) v = 0.1f;
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x * 0.5");
    std::atomic<bool> stop{false};
    std::atomic<int> bad{0};
    std::thread audio([&] {
        std::array<PortBus, 1> localOut{};
        while (!stop.load(std::memory_order_relaxed))
        {
            mod.process(ctx, in.data(), localOut.data());
            const float value = localOut[0].data[0][3];
            // Valores validos: cualquiera de los dos programas; con los reintentos agotados
            // ahora tambien es valido el paso directo de la entrada (0.4). Nunca una mezcla.
            const bool valid = std::fabs(value - 0.2f) <= 1.0e-5f || std::fabs(value - 0.1f) <= 1.0e-5f
                || std::fabs(value - 0.4f) <= 1.0e-5f;
            if (!valid) bad.fetch_add(1);
        }
    });
    for (int k = 0; k < 200000; ++k)
        mod.setTextParam(spec::TextParamId::expr_audio_formula, (k % 2) ? "x * 0.25" : "x * 0.5");
    stop.store(true, std::memory_order_relaxed);
    audio.join();
    check(bad.load() == 0, "expr_audio no lee un programa a medio escribir (solo resultado o paso directo)");

    // Reintentos agotados: otro hilo cambia el puntero publicado en cada vuelta, asi que
    // process casi nunca confirma. Tras kAcquireTries intentos debe dejar pasar la entrada
    // (0.4) y nunca devolver una mezcla.
    const void* slotA = ExprAudioTestProbe::active(mod);
    mod.setTextParam(spec::TextParamId::expr_audio_formula, "x * 0.25");
    const void* slotB = ExprAudioTestProbe::active(mod);
    check(slotA != nullptr && slotB != nullptr && slotA != slotB, "expr_audio publica en un hueco nuevo");
    std::atomic<bool> flip{false};
    std::atomic<int> passthrough{0};
    std::atomic<int> garbage{0};
    std::thread flipper([&] {
        const void* pins[2] = {slotA, slotB};
        int k = 0;
        while (!flip.load(std::memory_order_relaxed))
            ExprAudioTestProbe::storeActive(mod, pins[k++ & 1]);
    });
    std::array<PortBus, 1> localOut{};
    for (int block = 0; block < 200000; ++block)
    {
        mod.process(ctx, in.data(), localOut.data());
        const float value = localOut[0].data[0][3];
        if (std::fabs(value - 0.4f) <= 1.0e-5f) passthrough.fetch_add(1);
        else if (std::fabs(value - 0.2f) > 1.0e-5f && std::fabs(value - 0.1f) > 1.0e-5f) garbage.fetch_add(1);
    }
    flip.store(true, std::memory_order_relaxed);
    flipper.join();
    check(garbage.load() == 0, "expr_audio no mezcla programas con reintentos agotados");
    check(passthrough.load() > 0, "expr_audio deja pasar la entrada con reintentos agotados");
}

void testBlockGRemainingModules()
{
    ProcessContext ctx; ctx.sampleRate=1000.0; ctx.numSamples=16; ctx.transportPlaying=true;

    LfoModule pw; pw.prepare(48000.0,16); pw.reset(); pw.setParam(spec::ParamId::lfo_waveform,3); pw.setParam(spec::ParamId::lfo_rate,1); pw.setParam(spec::ParamId::lfo_pw,.25f); pw.setParam(spec::ParamId::lfo_bipolar,1);
    std::array<PortBus,3> pwIn{}; PortBus pwOut{}; int high=0,total=0;
    for(int chunk=0;chunk<3000;++chunk){pw.process(ctx,pwIn.data(),&pwOut);for(int i=0;i<16;i++){high+=pwOut.data[0][i]>0?1:0;total++;}}
    check(std::abs(high/static_cast<float>(total)-.25f)<.03f,"lfo pw 25%");
    pw.setParam(spec::ParamId::lfo_pw,.5f); pw.reset(); pw.setParam(spec::ParamId::lfo_waveform,3); pw.setParam(spec::ParamId::lfo_rate,1); pw.setParam(spec::ParamId::lfo_bipolar,1); for(auto&v:pwIn[2].data[0])v=.5f; high=0;total=0;
    for(int chunk=0;chunk<3000;++chunk){pw.process(ctx,pwIn.data(),&pwOut);for(int i=0;i<16;i++){high+=pwOut.data[0][i]>0?1:0;total++;}}
    check(std::abs(high/static_cast<float>(total)-.75f)<.03f,"lfo pw_cv suma .5");

    BitcrusherModule bit; bit.prepare(48000.0,16);bit.reset();bit.setParam(spec::ParamId::bitcrusher_rate,1);bit.setParam(spec::ParamId::bitcrusher_bits,24); PortBus bitIn[3]{};PortBus bitOut{};bitIn[0].data[0][0]=.3f;bitIn[1].data[0][0]=.3f;bit.process(ctx,bitIn,&bitOut);check(std::abs(bitOut.data[0][0]-.3f)<1e-5f,"bitcrusher default");
    BitcrusherModule crush;crush.prepare(48000.0,16);crush.reset();crush.setParam(spec::ParamId::bitcrusher_rate,1);crush.setParam(spec::ParamId::bitcrusher_bits,1);PortBus crushIn[3]{};PortBus crushOut{};crushIn[0].data[0][0]=.1f;crushIn[1].data[0][0]=.1f;crush.process(ctx,crushIn,&crushOut);check(std::abs(crushOut.data[0][0]-.1f)>.05f,"bitcrusher bits=1");check(crushOut.data[0][0]==1.0f,"bitcrusher bits=1 amplitude"); // amplitud cuantizada
    BitcrusherModule slow;slow.prepare(48000.0,16);slow.reset();slow.setParam(spec::ParamId::bitcrusher_rate,1);PortBus slowIn[3]{};PortBus slowOut{};slowIn[0].data[0][0]=.1f;slowIn[0].data[0][1]=.9f;slowIn[1].copyFrom(slowIn[0]);slowIn[2].data[0][0]=-1;slowIn[2].data[0][1]=-1;slow.process(ctx,slowIn,&slowOut);check(slowOut.data[0][0]==slowOut.data[0][1],"rate_cv negativo reduce sampling");
    BitcrusherModule rateHalf;rateHalf.prepare(48000.0,16);rateHalf.reset();rateHalf.setParam(spec::ParamId::bitcrusher_rate,.5f);PortBus rateIn[3]{};PortBus rateOut{};rateIn[0].data[0][0]=.1f;rateIn[0].data[0][1]=.9f;rateIn[1].copyFrom(rateIn[0]);rateHalf.process(ctx,rateIn,&rateOut);check(rateOut.data[0][0]==rateOut.data[0][1],"rate reduce sampling");

    auto renderAhd=[&](float hold,float holdCv){ EnvAhdModule env;env.prepare(1001.0,16);env.reset();env.setParam(spec::ParamId::env_ahd_attack,.001f);env.setParam(spec::ParamId::env_ahd_decay,.001f);env.setParam(spec::ParamId::env_ahd_hold,hold); PortBus in[4]{};PortBus out{};std::array<float,512> values{};int at=0;
        for(int chunk=0;chunk<32;++chunk){const bool gate=chunk==0;for(auto&v:in[0].data[0])v=gate?1.0f:0.0f;for(auto&v:in[1].data[0])v=0;for(auto&v:in[2].data[0])v=holdCv;for(auto&v:in[3].data[0])v=0;env.process(ctx,in,&out);for(int i=0;i<16;i++)values[at++]=out.data[0][i];}return values; };
    const int release=16; auto hold0=renderAhd(0,0); auto holdPos=renderAhd(.05f,0); auto holdCv=renderAhd(0,.05f);
    check(hold0[release-1]==1.0f && hold0[release+8]<1.0f,"env_ahd hold==0 comportamiento actual");check(holdPos[release+8]==1.0f,"env_ahd hold sostiene meseta");check(holdCv[release+8]==1.0f,"env_ahd hold_cv sostiene meseta");check(holdPos[release+64]<1.0f,"env_ahd hold pasa a decay");

    FairCompModule noSc;FairCompModule sc;noSc.prepare(48000.0,16);sc.prepare(48000.0,16);noSc.reset();sc.reset(); PortBus plainIn[3]{};PortBus scIn[3]{};PortBus plainOut[4]{};PortBus scOut[4]{};scIn[2].activeChannels=1;float noScLast=0,scLast=0;
    for(int chunk=0;chunk<32;++chunk){for(int i=0;i<16;i++){plainIn[0].data[0][i]=.5f;plainIn[1].data[0][i]=.5f;scIn[0].data[0][i]=.5f;scIn[1].data[0][i]=.5f;scIn[2].data[0][i]=1.0f;}noSc.process(ctx,plainIn,plainOut);sc.process(ctx,scIn,scOut);noScLast=plainOut[0].data[0][15];scLast=scOut[0].data[0][15];}
    check(scLast<noScLast,"fair_comp sidechain controla detector sobre in_l/in_r");check(std::isfinite(scLast),"fair_comp sidechain finite");
    FairCompModule nullSc;nullSc.prepare(48000.0,16);nullSc.reset();PortBus nullOut[4]{};nullSc.process(ctx,nullptr,nullOut);check(std::isfinite(nullOut[0].data[0][15]) && std::isfinite(nullOut[1].data[0][15]),"fair_comp sin sidechain nullptr");
}

void testWave37PdDspModules()
{
    constexpr std::uint32_t kN = static_cast<std::uint32_t>(kSubBlockSize);
    const ProcessContext ctx{48000.0, kN, 120.0, true, nullptr};
    auto hilb = createWave1Module(spec::ModuleId::hilbert);
    auto cmod = createWave1Module(spec::ModuleId::complex_mod);
    auto bonk = createWave1Module(spec::ModuleId::bonk);
    auto mtap = createWave1Module(spec::ModuleId::multi_tap_delay);
    check(hilb && cmod && bonk && mtap, "wave37 modules must exist");
    hilb->prepare(48000.0, kN); cmod->prepare(48000.0, kN);
    bonk->prepare(48000.0, kN); mtap->prepare(48000.0, kN);

    PortBus hIn[1]{}; PortBus hOut[2]{}; hIn[0].activeChannels = 1;
    double dot = 0.0, eRe = 0.0, eIm = 0.0;
    for (int b = 0; b < 256; ++b)
    {
        for (std::uint32_t i = 0; i < kN; ++i)
        {
            const std::uint32_t sampleIdx = static_cast<std::uint32_t>(b) * kN + i;
            hIn[0].data[0][i] = 0.5f * std::sin(6.2831853f * 1500.0f * static_cast<float>(sampleIdx) / 48000.0f);
        }
        hilb->process(ctx, hIn, hOut);
        if (b >= 252)
        {
            for (std::uint32_t i = 0; i < kN; ++i)
            {
                dot += hOut[0].data[0][i] * hOut[1].data[0][i];
                eRe += hOut[0].data[0][i] * hOut[0].data[0][i];
                eIm += hOut[1].data[0][i] * hOut[1].data[0][i];
            }
        }
    }
    check(eRe > 1.0 && eIm > 1.0 && std::abs(dot) < 0.1 * std::sqrt(eRe * eIm), "hilbert outputs must be quadrature");

    PortBus cmIn[4]{}; PortBus cmOut[2]{};
    cmIn[0].data[0][0] = 2.0f; cmIn[1].data[0][0] = 3.0f;
    cmIn[2].data[0][0] = 4.0f; cmIn[3].data[0][0] = -1.0f;
    cmod->process(ctx, cmIn, cmOut);
    check(std::abs(cmOut[0].data[0][0] - 11.0f) < 1e-4f && std::abs(cmOut[1].data[0][0] - 10.0f) < 1e-4f, "complex_mod formula");

    PortBus bIn[1]{}; PortBus bOut[3]{}; bIn[0].activeChannels = 1; bIn[0].data[0][0] = 0.9f;
    bonk->process(ctx, bIn, bOut);
    check(bOut[0].data[0][0] > 0.5f && bOut[1].data[0][0] > 0.8f, "bonk triggers on onset");

    mtap->setParam(spec::ParamId::multi_tap_delay_time_1, 0.005f);
    mtap->setParam(spec::ParamId::multi_tap_delay_time_2, 0.010f);
    PortBus mIn[2]{}; PortBus mOut[5]{}; mIn[0].activeChannels = 1; mIn[0].data[0][0] = 1.0f;
    mtap->process(ctx, mIn, mOut);
    mIn[0].data[0][0] = 0.0f;
    double tapEnergy = 0.0;
    for (int b = 0; b < 40; ++b)
    {
        mtap->process(ctx, mIn, mOut);
        for (std::uint32_t i = 0; i < kN; ++i) tapEnergy += std::abs(mOut[0].data[0][i]) + std::abs(mOut[1].data[0][i]);
    }
    check(tapEnergy > 0.5, "multi_tap_delay must emit delayed taps");
}

void testWave36FftModules()
{
    const ProcessContext ctx{48000.0, 64, 120.0, true, nullptr};
    RfftModule rfft; RifftModule rifft;
    rfft.prepare(48000.0, 64); rifft.prepare(48000.0, 64);
    rifft.setParam(spec::ParamId::rifft_normalize, 1.0f);
    PortBus in[2]{}; PortBus mid[2]{}; PortBus out[2]{};
    in[0].activeChannels = 1;
    for (int i = 0; i < 64; ++i) in[0].data[0][i] = 0.5f * std::sin(6.2831853f * 4.0f * static_cast<float>(i) / 64.0f);
    for (int b = 0; b < 3; ++b) { rfft.process(ctx, in, mid); rifft.process(ctx, mid, out); }
    check(std::abs(out[0].data[0][16] - in[0].data[0][16]) < 1e-4f, "rfft->rifft normalized roundtrip");

    FftComplexModule cfft; IfftComplexModule cifft;
    cfft.prepare(48000.0, 64); cifft.prepare(48000.0, 64);
    cifft.setParam(spec::ParamId::ifft_complex_normalize, 1.0f);
    for (int b = 0; b < 3; ++b) { cfft.process(ctx, in, mid); cifft.process(ctx, mid, out); }
    check(std::abs(out[0].data[0][16] - in[0].data[0][16]) < 1e-4f, "fft_complex->ifft_complex normalized roundtrip");

    FftFilterModule flt;
    flt.prepare(48000.0, 64);
    flt.setParam(spec::ParamId::fft_filter_mode, 0.0f);
    flt.setParam(spec::ParamId::fft_filter_cutoff, 0.1f);
    PortBus fIn[3]{}; PortBus fOut[1]{}; fIn[0].activeChannels = 1;
    double highEnergy = 0.0;
    for (int b = 0; b < 10; ++b)
    {
        for (int i = 0; i < 64; ++i) fIn[0].data[0][i] = 0.5f * std::sin(6.2831853f * 20.0f * static_cast<float>(i) / 64.0f);
        flt.process(ctx, fIn, fOut);
        if (b >= 6) for (int i = 0; i < 64; ++i) highEnergy += fOut[0].data[0][i] * fOut[0].data[0][i];
    }
    check(std::isfinite(highEnergy) && highEnergy < 0.5, "fft_filter lowpass attenuates high frequencies");
}

void testAudioIo8Multichannel()
{
    ModularSession session;
    session.prepare(48000.0, 64);

    const std::vector<std::pair<std::uint32_t, spec::ModuleId>> modules{
        {1, spec::ModuleId::audio_in_8},
        {2, spec::ModuleId::audio_out_8},
    };
    std::vector<GraphWireSpec> wires;
    for (std::uint16_t ch = 0; ch < 8; ++ch)
        wires.push_back({1, ch, 2, ch, false});
    const std::vector<SessionParamInit> initParams{
        {2, spec::ParamId::audio_out_8_level, 1.0f},
        {2, spec::ParamId::audio_out_8_limiter, 0.0f},
    };
    check(session.applyGraph(modules, wires, initParams, 1, 2), "audio_in_8 -> audio_out_8 patch must load");

    std::array<std::array<float, 32>, 8> inBuf{};
    std::array<std::array<float, 32>, 8> outBuf{};
    const float* inPtrs[8]{};
    float* outPtrs[8]{};
    for (int ch = 0; ch < 8; ++ch)
    {
        for (int s = 0; s < 32; ++s)
            inBuf[ch][s] = 0.05f * static_cast<float>(ch + 1) * std::sin(6.2831853f * static_cast<float>(s) / 32.0f);
        inPtrs[ch] = inBuf[ch].data();
        outPtrs[ch] = outBuf[ch].data();
    }
    session.beginAudioCallback();
    for (int b = 0; b < 12; ++b)
        session.processBlock(inPtrs, 8, outPtrs, 8, 32);
    session.endAudioCallback();
    const float refWave = std::sin(6.2831853f * 8.0f / 32.0f);
    for (int ch = 0; ch < 8; ++ch)
        check(std::abs(outBuf[ch][8] - 0.05f * static_cast<float>(ch + 1) * refWave) < 0.01f, "audio_out_8 8ch discrete routing");

    // Host estereo (2 salidas): impares (0,2,4,6 -> 0.05*(1+3+5+7)=0.8) a L y pares (0.05*(2+4+6+8)=1.0) a R.
    for (auto& b : outBuf) b.fill(0.0f);
    session.beginAudioCallback();
    session.processBlock(inPtrs, 8, outPtrs, 2, 32);
    session.endAudioCallback();
    check(std::abs(outBuf[0][8] - 0.8f * refWave) < 0.05f, "audio_out_8 stereo folddown L");
    check(std::abs(outBuf[1][8] - 1.0f * refWave) < 0.05f, "audio_out_8 stereo folddown R");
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
        testWave27ModulesRuntimeFinite();
        testWave27DspBehavior();
        testWave28ModulesRuntimeFinite();
        testWave28DspBehavior();
        testGridsBarPattern();
        testGridsMapProgression();
        testGridsPatternMap();
        testGridsDensityChaosAndReset();
        testPlaitsModelTuning();
        testPlaitsPercussionRetrigger();
        testPlaitsHighNoteResonanceStability();
        testPlaitsPolyphonyLimit();
        testPlaitsModelVoiceCeilings();
        testPlaitsResampleAliasing();
        testModuleBypassGraph();
        testWave29PolyModules();
        testCpuMeterTelemetry();
        testUserSamplerModule();
        testTunerAndCvMeterModules();
        testVcoAmpCvScalesOutput();
        testAdsrTimeCvScaling();
        testAdsrSetTimesParity();
        testAdsrKnobDoesNotOverrideCv();
        testBlockGDriveResetAndMixCv();
        testTextParamBuffers();
        testButtercoef3Module();
        testExprAudioModule();
        testExprAudioSwapIsSafe();
        testBlockGRemainingModules();
        testWave33MutableModules();
        testWave34MutableModules();
        testWave38MutableModules();
        testBrdsPortModules();
        // clds smoke
        {
            auto m = createWave1Module(spec::ModuleId::clds); check(m != nullptr, "clds adapter");
            m->prepare(48000.0, 16); m->reset();
            ProcessContext ctx{48000.0,16,120.0,false,nullptr}; PortBus in[20]{}; PortBus out[4]{}; float e=0.0f;
            for(int chunk=0; chunk<64; ++chunk){ for(int i=0;i<16;++i){ in[0].data[0][i]=0.2f*std::sin((chunk*16+i)*0.05f); in[1].data[0][i]=in[0].data[0][i]; in[3].data[0][i]=(chunk==1&&i==0)?1.0f:0.0f; } m->process(ctx,in,out); for(int i=0;i<16;++i){ check(std::isfinite(out[0].data[0][i]) && std::isfinite(out[1].data[0][i]), "clds finite"); e+=std::fabs(out[0].data[0][i])+std::fabs(out[1].data[0][i]); } }
            check(e>1e-4f, "clds musical response");
        }
        testSignalProbe();
        testAudioIo8Multichannel();
        testWave36FftModules();
        testWave37PdDspModules();
        // rngs/tiar/drj portable smoke
        {
            const spec::ModuleId ids[] = {spec::ModuleId::rngs_chorus, spec::ModuleId::rngs_ensemble, spec::ModuleId::tiar_fold, spec::ModuleId::tiar_lphp1, spec::ModuleId::drj_glide_fast, spec::ModuleId::drj_sin_ph_b};
            const char* names[] = {"rngs_chorus","rngs_ensemble","tiar_fold","tiar_lphp1","drj_glide_fast","drj_sin_ph_b"};
            for (int m=0;m<6;++m) {
                auto mod = createWave1Module(ids[m]); check(mod != nullptr, names[m]);
                ProcessContext ctx{48000.0, 16, 120.0, false, nullptr};
                PortBus in[24]{}; PortBus out[4]{}; for(auto& b:in){b.activeChannels=1; std::memset(b.data,0,sizeof(b.data));} for(auto& b:out){b.activeChannels=1; std::memset(b.data,0,sizeof(b.data));}
                mod->prepare(48000.0,16); mod->reset(); float e=0.0f;
                for(int chunk=0; chunk<32; ++chunk){
                    for(int i=0;i<16;++i){ in[0].data[0][i]=0.3f*std::sin((chunk*16+i)*0.07f); in[1].data[0][i]=in[0].data[0][i]*0.8f; in[2].data[0][i]=(chunk==2&&i==0)?1.0f:0.0f; }
                    mod->process(ctx,in,out);
                    for(int i=0;i<16;++i){ check(std::isfinite(out[0].data[0][i]), "portable finite"); e+=std::fabs(out[0].data[0][i]); }
                }
                (void)e; (void)names;
            }
        }

        std::cout << "ALL_PHASE1_CORE_TESTS_PASSED (88/88)\n";
        return 0;
    }
    catch (const std::exception& ex)
    {
        std::cerr << "TEST_FAILURE: " << ex.what() << "\n";
        return 1;
    }
}
