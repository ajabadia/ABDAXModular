#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Modules/Wave1Modules.h"

#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <new>
#include <vector>

namespace {
std::atomic<bool> gTrackAllocs{false};
std::atomic<std::uint64_t> gAllocCount{0};
} // namespace

void* operator new(std::size_t size)
{
    if (gTrackAllocs.load(std::memory_order_relaxed))
    {
        gAllocCount.fetch_add(1, std::memory_order_relaxed);
    }
    void* ptr = std::malloc(size == 0 ? 1 : size);
    if (!ptr) throw std::bad_alloc();
    return ptr;
}

void* operator new[](std::size_t size)
{
    return ::operator new(size);
}

void operator delete(void* ptr) noexcept { std::free(ptr); }
void operator delete[](void* ptr) noexcept { std::free(ptr); }
void operator delete(void* ptr, std::size_t) noexcept { std::free(ptr); }
void operator delete[](void* ptr, std::size_t) noexcept { std::free(ptr); }

int main()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    auto midi = std::dynamic_pointer_cast<MidiCvModule>(createWave1Module(spec::ModuleId::midi_cv));
    auto vco = createWave1Module(spec::ModuleId::vco);
    auto mixer = createWave1Module(spec::ModuleId::mixer);
    auto vcf = createWave1Module(spec::ModuleId::vcf);
    auto adsr = createWave1Module(spec::ModuleId::adsr);
    auto vca = createWave1Module(spec::ModuleId::vca);
    auto vu = createWave1Module(spec::ModuleId::vu_scope);
    auto out = createWave1Module(spec::ModuleId::audio_out);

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
        {1, 0, 2, 0, false}, {1, 1, 5, 0, false}, {2, 0, 3, 0, true},
        {3, 0, 4, 0, false}, {5, 0, 4, 1, false}, {5, 0, 6, 1, false},
        {4, 0, 6, 0, false}, {6, 0, 7, 0, true},  {7, 0, 8, 0, false},
        {7, 0, 8, 1, false},
    };

    GraphEngine engine;
    engine.prepare(48000.0, 512);
    engine.publishGraph(CompiledGraph::build(nodes, wires, 0, 8));

    std::vector<float> outL(512, 0.0f), outR(512, 0.0f);
    midi->noteOn(36, 0.9f);
    engine.processBlock(nullptr, nullptr, outL.data(), outR.data(), 512); // warm-up

    constexpr int kBlocks = 500;
    gAllocCount.store(0, std::memory_order_seq_cst);
    gTrackAllocs.store(true, std::memory_order_seq_cst);

    const auto t0 = std::chrono::steady_clock::now();
    for (int blk = 0; blk < kBlocks; ++blk)
    {
        if ((blk % 25) == 0) engine.pushParamChange(4, spec::ParamId::vcf_cutoff, 400.0f + static_cast<float>(blk));
        engine.processBlock(nullptr, nullptr, outL.data(), outR.data(), 512);
    }
    const auto t1 = std::chrono::steady_clock::now();

    gTrackAllocs.store(false, std::memory_order_seq_cst);
    const std::uint64_t allocs = gAllocCount.load(std::memory_order_seq_cst);
    const double wallMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
    const double audioMs = (static_cast<double>(kBlocks) * 512.0 / 48000.0) * 1000.0;
    const double cpuPct = (wallMs / audioMs) * 100.0;

    std::cout << "BENCHMARK_500_BLOCKS allocs=" << allocs
              << " wallMs=" << wallMs
              << " audioMs=" << audioMs
              << " cpuPct=" << cpuPct << "%\n";

    if (allocs != 0)
    {
        std::cerr << "BENCHMARK_FAIL: heap allocations detected in audio loop!\n";
        return 1;
    }
    if (cpuPct >= 50.0)
    {
        std::cerr << "BENCHMARK_FAIL: CPU budget exceeded 50%!\n";
        return 1;
    }
    return 0;
}
