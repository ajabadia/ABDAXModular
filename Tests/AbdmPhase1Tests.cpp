#include "Core/AbdmWasmBridge.h"
#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Modules/Wave1Modules.h"

#include <cmath>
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

} // namespace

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
        std::cout << "ALL_PHASE1_CORE_TESTS_PASSED (8/8)\n";
        return 0;
    }
    catch (const std::exception& ex)
    {
        std::cerr << "TEST_FAILURE: " << ex.what() << "\n";
        return 1;
    }
}
