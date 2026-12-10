#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Modules/Wave1Modules.h"
#include "Modules/Wave28MutableModules.h"
#include "Modules/Wave33MutableModules.h"
#include "Modules/CldsModule.h"
#include "Modules/Wave39PortableModules.h"

#include <array>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdlib>
#include <iostream>
#include <memory>
#include <new>
#include <vector>

#ifdef _WIN32
#include <windows.h>
#endif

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

namespace {

bool wave12ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[8]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 8; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.35f;
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            inputs[0].data[0][i] = 1.0f;
            inputs[1].data[0][i] = 1.0f;
        }

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE12_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            if (!std::isfinite(outputs[0].data[0][i]))
            {
                std::cerr << "WAVE12_FINITE_FAIL: " << names[m] << "\n";
                return false;
            }
        }
    }
    std::cout << "WAVE12_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave13ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::decim_delay,
        spec::ModuleId::enhancer,
        spec::ModuleId::combulator,
    };
    const char* const names[] = { "decim_delay", "enhancer", "combulator" };

    for (std::size_t m = 0; m < 3; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[8]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 8; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE13_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            if (!std::isfinite(outputs[0].data[0][i]))
            {
                std::cerr << "WAVE13_FINITE_FAIL: " << names[m] << "\n";
                return false;
            }
        }
    }
    std::cout << "WAVE13_ZERO_ALLOC probe=ok modules=3\n";
    return true;
}

bool wave14ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::vox_osc,
        spec::ModuleId::dwgs_osc,
        spec::ModuleId::cz_env8,
        spec::ModuleId::mod_seq_16,
    };
    const char* const names[] = { "vox_osc", "dwgs_osc", "cz_env8", "mod_seq_16" };

    for (std::size_t m = 0; m < 4; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[8]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 8; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.bpm = 120.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE14_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t i = 0; i < kSubBlockSize; ++i)
        {
            if (!std::isfinite(outputs[0].data[0][i]))
            {
                std::cerr << "WAVE14_FINITE_FAIL: " << names[m] << "\n";
                return false;
            }
        }
    }
    std::cout << "WAVE14_ZERO_ALLOC probe=ok modules=4\n";
    return true;
}

bool wave15ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::supersaw,
        spec::ModuleId::quad_sine,
        spec::ModuleId::schmitt_trigger,
        spec::ModuleId::multimode_svf,
        spec::ModuleId::sync_saw,
    };
    const char* const names[] = { "supersaw", "quad_sine", "schmitt_trigger", "multimode_svf", "sync_saw" };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[8]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 8; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE15_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 4; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE15_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE15_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave16ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::notch_filter,
        spec::ModuleId::pink_noise,
        spec::ModuleId::lfsr_burst,
        spec::ModuleId::gate_delay,
        spec::ModuleId::sine_harmonics,
    };
    const char* const names[] = { "notch_filter", "pink_noise", "lfsr_burst", "gate_delay", "sine_harmonics" };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE16_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 4; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE16_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE16_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave17ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::lfsr_seq,
        spec::ModuleId::mixer_8,
        spec::ModuleId::demux_8,
        spec::ModuleId::graphic_eq,
        spec::ModuleId::allpass_section,
    };
    const char* const names[] = { "lfsr_seq", "mixer_8", "demux_8", "graphic_eq", "allpass_section" };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[8]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE17_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 8; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE17_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE17_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave18ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::slew_limiter,
        spec::ModuleId::burst_gate,
        spec::ModuleId::step_counter,
        spec::ModuleId::gate_decoder,
        spec::ModuleId::delta,
    };
    const char* const names[] = { "slew_limiter", "burst_gate", "step_counter", "gate_decoder", "delta" };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE18_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE18_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE18_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave19ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::tri_vco,
        spec::ModuleId::sync_square,
        spec::ModuleId::loop_env,
        spec::ModuleId::noise_gauss,
        spec::ModuleId::lfo_sine,
    };
    const char* const names[] = { "tri_vco", "sync_square", "loop_env", "noise_gauss", "lfo_sine" };

    for (std::size_t m = 0; m < 5; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE19_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE19_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE19_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave20ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::gate_and,
        spec::ModuleId::gate_xor,
        spec::ModuleId::toggle_ff,
        spec::ModuleId::impulse,
        spec::ModuleId::env_ad,
        spec::ModuleId::env_line2,
        spec::ModuleId::supersquare,
        spec::ModuleId::bitcrusher,
        spec::ModuleId::mux8,
        spec::ModuleId::stereo_lp,
    };
    const char* const names[] = { "gate_and", "gate_xor", "toggle_ff", "impulse", "env_ad",
                                  "env_line2", "supersquare", "bitcrusher", "mux8", "stereo_lp" };

    for (std::size_t m = 0; m < 10; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE20_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE20_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE20_ZERO_ALLOC probe=ok modules=10\n";
    return true;
}

bool wave21ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::bandpass,
        spec::ModuleId::highpass,
        spec::ModuleId::para_eq,
        spec::ModuleId::phasor,
        spec::ModuleId::env_ahd,
        spec::ModuleId::gate_or,
        spec::ModuleId::cv_scenes,
        spec::ModuleId::window_shape,
        spec::ModuleId::pm_sine,
        spec::ModuleId::note_to_hz,
    };
    const char* const names[] = { "bandpass", "highpass", "para_eq", "phasor", "env_ahd",
                                  "gate_or", "cv_scenes", "window_shape", "pm_sine", "note_to_hz" };

    for (std::size_t m = 0; m < 10; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE21_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE21_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE21_ZERO_ALLOC probe=ok modules=10\n";
    return true;
}

bool wave22ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE22_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE22_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE22_ZERO_ALLOC probe=ok modules=8\n";
    return true;
}

bool wave23ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE23_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE23_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE23_ZERO_ALLOC probe=ok modules=8\n";
    return true;
}

bool wave24ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE24_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE24_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE24_ZERO_ALLOC probe=ok modules=6\n";
    return true;
}

bool wave25ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::clock_multiplier,
        spec::ModuleId::precision_adder,
        spec::ModuleId::peak_hold,
        spec::ModuleId::stereo_width,
        spec::ModuleId::ping_pong_delay,
        spec::ModuleId::octave_switch,
    };
    const char* const names[] = { "clock_multiplier", "precision_adder", "peak_hold",
                                  "stereo_width", "ping_pong_delay", "octave_switch" };

    for (std::size_t m = 0; m < 6; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE25_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE25_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE25_ZERO_ALLOC probe=ok modules=6\n";
    return true;
}

bool wave26ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE26_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE26_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE26_ZERO_ALLOC probe=ok modules=5\n";
    return true;
}

bool wave27ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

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
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE27_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE27_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE27_ZERO_ALLOC probe=ok modules=7\n";
    return true;
}

bool wave33ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {spec::ModuleId::mi_stages, spec::ModuleId::mi_blades, spec::ModuleId::mi_streams};
    const char* const names[] = {"mi_stages", "mi_blades", "mi_streams"};
    const std::size_t numOutputs[] = {6, 2, 2};

    for (std::size_t m = 0; m < 3; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE33_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < numOutputs[m]; ++out)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE33_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
    }
    std::cout << "WAVE33_ZERO_ALLOC probe=ok modules=3 allocs=0\n";
    return true;
}

bool wave34ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {spec::ModuleId::mi_elements, spec::ModuleId::mi_frames, spec::ModuleId::mi_edges, spec::ModuleId::mi_peaks};
    const char* const names[] = {"mi_elements", "mi_frames", "mi_edges", "mi_peaks"};
    const std::size_t numOutputs[] = {2, 5, 2, 2};

    for (std::size_t m = 0; m < 4; ++m)
    {
        auto module = createWave1Module(ids[m]); if (!module) return false; module->prepare(48000.0, 64); module->reset();
        PortBus inputs[12]{}; PortBus outputs[12]{}; for (std::size_t p = 0; p < 12; ++p) for (std::size_t i = 0; i < kSubBlockSize; ++i) inputs[p].data[0][i] = 0.25f;
        ProcessContext ctx{}; ctx.sampleRate = 48000.0; ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
        gAllocCount.store(0, std::memory_order_seq_cst); gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block) module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);
        if (gAllocCount.load(std::memory_order_seq_cst) != 0) { std::cerr << "WAVE34_ZERO_ALLOC_FAIL: " << names[m] << "\n"; return false; }
        for (std::size_t out = 0; out < numOutputs[m]; ++out) for (std::size_t i = 0; i < kSubBlockSize; ++i)
            if (!std::isfinite(outputs[out].data[0][i])) { std::cerr << "WAVE34_FINITE_FAIL: " << names[m] << "\n"; return false; }
    }
    std::cout << "WAVE34_ZERO_ALLOC probe=ok modules=4 allocs=0\n"; return true;
}

bool wave38ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;
    auto module = createWave1Module(spec::ModuleId::mi_beads); if (!module) return false; module->prepare(48000.0, 64); module->reset();
    PortBus inputs[12]{}; PortBus outputs[12]{}; for (std::size_t p = 0; p < 8; ++p) for (std::size_t i = 0; i < kSubBlockSize; ++i) inputs[p].data[0][i] = 0.1f;
    ProcessContext ctx{}; ctx.sampleRate = 48000.0; ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    gAllocCount.store(0, std::memory_order_seq_cst); gTrackAllocs.store(true, std::memory_order_seq_cst);
    for (int block = 0; block < 64; ++block) module->process(ctx, inputs, outputs);
    gTrackAllocs.store(false, std::memory_order_seq_cst);
    if (gAllocCount.load(std::memory_order_seq_cst) != 0) { std::cerr << "WAVE38_ZERO_ALLOC_FAIL: mi_beads\n"; return false; }
    for (std::size_t out = 0; out < 2; ++out) for (std::size_t i = 0; i < kSubBlockSize; ++i) if (!std::isfinite(outputs[out].data[0][i])) { std::cerr << "WAVE38_FINITE_FAIL: mi_beads\n"; return false; }
    std::cout << "WAVE38_ZERO_ALLOC probe=ok modules=1 allocs=0\n"; return true;
}

bool brdsPortZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;
    const spec::ModuleId ids[] = {
        spec::ModuleId::brds_csaw, spec::ModuleId::brds_vowel, spec::ModuleId::brds_wavetables,
        spec::ModuleId::brds_blown, spec::ModuleId::brds_bowed, spec::ModuleId::brds_fluted,
    };
    const char* const names[] = { "brds_csaw","brds_vowel","brds_wavetables","brds_blown","brds_bowed","brds_fluted" };
    for (std::size_t m = 0; m < 6; ++m)
    {
        auto module = createWave1Module(ids[m]); if (!module) return false; module->prepare(48000.0, 64); module->reset();
        PortBus inputs[12]{}; PortBus outputs[12]{}; for (std::size_t p = 0; p < 4; ++p) for (std::size_t i = 0; i < kSubBlockSize; ++i) inputs[p].data[0][i] = (p==3&&i==0)?1.0f:0.2f;
        ProcessContext ctx{}; ctx.sampleRate = 48000.0; ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
        gAllocCount.store(0, std::memory_order_seq_cst); gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block) module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);
        if (gAllocCount.load(std::memory_order_seq_cst) != 0) { std::cerr << "BRDS_PORT_ZERO_ALLOC_FAIL: " << names[m] << "\n"; return false; }
        for (std::size_t i = 0; i < kSubBlockSize; ++i) if (!std::isfinite(outputs[0].data[0][i])) { std::cerr << "BRDS_PORT_FINITE_FAIL: " << names[m] << "\n"; return false; }
    }
    std::cout << "BRDS_PORT_ZERO_ALLOC probe=ok modules=6 allocs=0\n"; return true;
}
static bool benchWave39ZeroAlloc() {
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;
    const spec::ModuleId ids[] = {
        spec::ModuleId::clds, spec::ModuleId::rngs_chorus, spec::ModuleId::rngs_ensemble,
        spec::ModuleId::tiar_fold, spec::ModuleId::tiar_lphp1, spec::ModuleId::drj_glide_fast,
        spec::ModuleId::drj_sin_ph_b,
    };
    const char* const names[] = { "clds","rngs_chorus","rngs_ensemble","tiar_fold","tiar_lphp1","drj_glide_fast","drj_sin_ph_b" };
    for (int m = 0; m < 7; ++m)
    {
        auto module = createWave1Module(ids[m]); if (!module) return false;
        module->prepare(48000.0, 64); module->reset();
        PortBus inputs[24]{}; PortBus outputs[4]{};
        for (auto& b : inputs) { b.activeChannels = 1; std::memset(b.data, 0, sizeof(b.data)); }
        for (auto& b : outputs) { b.activeChannels = 1; std::memset(b.data, 0, sizeof(b.data)); }
        ProcessContext ctx{}; ctx.sampleRate = 48000.0; ctx.numSamples = 64; ctx.transportPlaying = true;
        gTrackAllocs.store(false, std::memory_order_seq_cst); gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int b = 0; b < 128; ++b) module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);
        if (gAllocCount.load(std::memory_order_seq_cst) != 0) { std::cerr << "WAVE39_ZERO_ALLOC_FAIL: " << names[m] << "\n"; return false; }
        for (std::size_t i = 0; i < 64; ++i) if (!std::isfinite(outputs[0].data[0][i])) { std::cerr << "WAVE39_FINITE_FAIL: " << names[m] << "\n"; return false; }
    }
    std::cout << "WAVE39_ZERO_ALLOC probe=ok modules=7 allocs=0\n"; return true;
}

bool wave28ZeroAllocProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::mi_plaits,
        spec::ModuleId::mi_marbles,
        spec::ModuleId::mi_tides,
        spec::ModuleId::mi_warps,
        spec::ModuleId::mi_ripples,
        spec::ModuleId::mi_grids,
    };
    const char* const names[] = { "mi_plaits", "mi_marbles", "mi_tides",
                                  "mi_warps", "mi_ripples", "mi_grids" };

    for (std::size_t m = 0; m < 6; ++m)
    {
        auto module = createWave1Module(ids[m]);
        if (!module) return false;
        module->prepare(48000.0, 64);
        module->reset();

        PortBus inputs[12]{};
        PortBus outputs[12]{};
        for (std::size_t p = 0; p < 12; ++p)
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
                inputs[p].data[0][i] = 0.25f;

        ProcessContext ctx{};
        ctx.sampleRate = 48000.0;
        ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);

        gAllocCount.store(0, std::memory_order_seq_cst);
        gTrackAllocs.store(true, std::memory_order_seq_cst);
        for (int block = 0; block < 32; ++block)
            module->process(ctx, inputs, outputs);
        gTrackAllocs.store(false, std::memory_order_seq_cst);

        if (gAllocCount.load(std::memory_order_seq_cst) != 0)
        {
            std::cerr << "WAVE28_ZERO_ALLOC_FAIL: " << names[m] << "\n";
            return false;
        }
        for (std::size_t out = 0; out < 12; ++out)
        {
            for (std::size_t i = 0; i < kSubBlockSize; ++i)
            {
                if (!std::isfinite(outputs[out].data[0][i]))
                {
                    std::cerr << "WAVE28_FINITE_FAIL: " << names[m] << "\n";
                    return false;
                }
            }
        }
    }
    std::cout << "WAVE28_ZERO_ALLOC probe=ok modules=6 allocs=0\n";
    return true;
}

#ifdef _WIN32
// Keeps the per-model sweep stable on a busy desktop.
static void pinBenchmarkThread()
{
    SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    SetThreadAffinityMask(GetCurrentThread(), static_cast<DWORD_PTR>(1) << 2);
}
#endif

// PLAITS_ONLY=<model> limita el barrido a un modelo, para comparar A/B.
static int onlyModelFromEnv()
{
#if defined(_MSC_VER)
    char* value = nullptr;
    size_t size = 0;
    if (_dupenv_s(&value, &size, "PLAITS_ONLY") != 0 || value == nullptr) return -1;
    const int only = std::atoi(value);
    std::free(value);
    return only;
#else
    const char* value = std::getenv("PLAITS_ONLY");
    return value != nullptr ? std::atoi(value) : -1;
#endif
}

// Sonda temporal: mide el plegado del remuestreo interno de mi_plaits. Genera
// un diente de sierra brillante (modelo 0) a 44,1 y 96 kHz y compara, en el
// render de 96 kHz, el armonico que cae entre 22 y 24 kHz con la energia que ese
// mismo armonico deja en su frecuencia de plegado en el render de 44,1 kHz.
namespace {

double windowedToneMag(const std::vector<float>& x, double hz, double sr, std::size_t begin)
{
    constexpr std::size_t kN = 65536;
    const double w = 2.0 * 3.14159265358979323846 * hz / sr;
    double re = 0.0;
    double im = 0.0;
    for (std::size_t n = 0; n < kN; ++n)
    {
        const double hann = 0.5 - 0.5 * std::cos(2.0 * 3.14159265358979323846
                                                   * static_cast<double>(n) / static_cast<double>(kN - 1));
        const double v = static_cast<double>(x[begin + n]) * hann;
        re += v * std::cos(w * static_cast<double>(n));
        im -= v * std::sin(w * static_cast<double>(n));
    }
    return std::sqrt(re * re + im * im) * (2.0 / static_cast<double>(kN));
}

std::vector<float> renderPlaitsAt(double sr, int blocks)
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;
    auto module = std::dynamic_pointer_cast<MiPlaitsModule>(createWave1Module(spec::ModuleId::mi_plaits));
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
    mono.reserve(static_cast<std::size_t>(blocks) * kSubBlockSize);
    for (int block = 0; block < blocks; ++block)
    {
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
        {
            in[0].data[0][i] = 0.0f;
            in[1].data[0][i] = 1.0f;
        }
        module->process(ctx, in, out);
        for (std::uint32_t i = 0; i < kSubBlockSize; ++i) mono.push_back(out[0].data[0][i]);
    }
    return mono;
}

} // namespace

void plaitsResampleProbe()
{
    constexpr int kBlocks = 6000;
    constexpr double kPlaitsRate = 47872.34;
    std::vector<float> at44;
    std::vector<float> at96;
    const double rates[] = { 44100.0, 96000.0 };
    for (const double sr : rates)
    {
        double bestMs = 1.0e30;
        for (int repeat = 0; repeat < 3; ++repeat)
        {
            const auto t0 = std::chrono::steady_clock::now();
            const std::vector<float> mono = renderPlaitsAt(sr, kBlocks);
            const auto t1 = std::chrono::steady_clock::now();
            const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
            if (ms < bestMs) bestMs = ms;
            if (sr < 48000.0) at44 = mono;
            else at96 = mono;
        }
        const double audioMs = static_cast<double>(kBlocks)
            * abd::axmod::dsp::kSubBlockSize / sr * 1000.0;
        std::printf("PLAITS_RESAMPLE_RATE sr=%.0f cpuPct=%.2f wallMs=%.1f\n",
                    sr, bestMs / audioMs * 100.0, bestMs);
    }
    if (at44.size() < 70000 || at96.size() < 70000) return;
    const std::size_t begin44 = at44.size() - 65536;
    const std::size_t begin96 = at96.size() - 65536;
    std::printf("PLAITS_RESAMPLE f0=261.6256\n");
    for (int k = 85; k <= 92; ++k)
    {
        const double src = 261.6256 * static_cast<double>(k);
        if (src >= kPlaitsRate * 0.5) continue;
        const double alias = 44100.0 - src;
        const double src96 = windowedToneMag(at96, src, 96000.0, begin96);
        const double alias44 = windowedToneMag(at44, alias, 44100.0, begin44);
        const double alias96 = windowedToneMag(at96, alias, 96000.0, begin96);
        const double db = 20.0 * std::log10((alias44 + 1.0e-12) / (src96 + 1.0e-12));
        std::printf("PLAITS_RESAMPLE k=%d src=%.0f alias=%.0f src96=%.3e alias44=%.3e alias96=%.3e relDb=%.1f\n",
                    k, src, alias, src96, alias44, alias96, db);
    }
}

// CPU per Plaits model with 16 active voices.
void plaitsModelSweep()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

#ifdef _WIN32
    pinBenchmarkThread();
#endif

    constexpr int kWarmup = 64;
    constexpr int kBlocks = 500;
    constexpr int kRepeats = 2;
    constexpr std::uint32_t kVoices = 16;
    const double sr = 47872.34;
    const double audioMs = static_cast<double>(kBlocks) * static_cast<double>(kSubBlockSize) / sr * 1000.0;

    ProcessContext ctx{};
    ctx.sampleRate = sr;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    ctx.bpm = 120.0;

    std::vector<std::array<PortBus, 5>> snapshots(15);
    for (auto& snap : snapshots)
    {
        for (std::uint32_t p = 0; p < 5; ++p)
        {
            snap[p].activeChannels = kVoices;
            for (std::uint32_t ch = 0; ch < kVoices; ++ch)
            {
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                {
                    const float v = (p == 0) ? 0.0f : (p == 1 ? 1.0f : 0.0f);
                    snap[p].data[ch][i] = v;
                }
            }
        }
    }

    std::printf("PLAITS_MODELS sr=47872.34 voices=16 blocks=%d\n", kBlocks);
    const int only = onlyModelFromEnv();
    for (int model = 0; model < 24; ++model)
    {
        if (only >= 0 && model != only)
            continue;
        auto module = createWave1Module(spec::ModuleId::mi_plaits);
        if (!module) return;
        module->prepare(sr, static_cast<std::uint32_t>(kSubBlockSize));
        module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(model));
        module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
        module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);

        PortBus outputs[2]{};
        double bestMs = 1.0e30;
        for (int repeat = 0; repeat < kRepeats; ++repeat)
        {
            module->reset();
            for (int block = 0; block < kWarmup; ++block)
                module->process(ctx, snapshots[block % 15].data(), outputs);
            const auto t0 = std::chrono::steady_clock::now();
            for (int block = 0; block < kBlocks; ++block)
                module->process(ctx, snapshots[block % 15].data(), outputs);
            const auto t1 = std::chrono::steady_clock::now();
            const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
            if (ms < bestMs) bestMs = ms;
        }
        std::printf("PLAITS_MODEL model=%d voices=%u cpuPct=%.3f wallMs=%.3f\n", model,
                    static_cast<unsigned>(outputs[0].activeChannels),
                    bestMs / audioMs * 100.0, bestMs);
    }
}

// Coste del modelo 14 (Chord) con limite de polifonia. El motor renderiza
// kChordNumVoices (4 notas + 1) por voz y por muestra, asi que el sobrecoste
// escala con las voces que se procesan: limitar la polifonia lo divide sin
// tocar el timbre de cada voz.
void plaitsChordLimitProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

#ifdef _WIN32
    pinBenchmarkThread();
#endif

    constexpr int kWarmup = 32;
    constexpr int kBlocks = 400;
    constexpr int kRepeats = 2;
    constexpr std::uint32_t kRequested = 16;
    constexpr int kModel = 14;
    const double sr = 47872.34;
    const double audioMs = static_cast<double>(kBlocks) * static_cast<double>(kSubBlockSize) / sr * 1000.0;

    ProcessContext ctx{};
    ctx.sampleRate = sr;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    ctx.bpm = 120.0;

    std::vector<std::array<PortBus, 5>> snapshots(15);
    for (auto& snap : snapshots)
    {
        for (std::uint32_t p = 0; p < 5; ++p)
        {
            snap[p].activeChannels = kRequested;
            for (std::uint32_t ch = 0; ch < kRequested; ++ch)
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    snap[p].data[ch][i] = (p == 1) ? 1.0f : 0.0f;
        }
    }

    const auto makeModule = []() {
        return std::dynamic_pointer_cast<MiPlaitsModule>(createWave1Module(spec::ModuleId::mi_plaits));
    };

    std::printf("PLAITS_CHORD_LIMIT sr=47872.34 requestedVoices=%u blocks=%d\n",
                static_cast<unsigned>(kRequested), kBlocks);
    const std::uint32_t limits[] = { kRequested, 8u, 4u, 1u };
    for (const std::uint32_t limit : limits)
    {
        auto module = makeModule();
        if (!module) return;
        module->prepare(sr, static_cast<std::uint32_t>(kSubBlockSize));
        module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(kModel));
        module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
        module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);
        module->setPolyphonyLimit(limit);

        PortBus outputs[2]{};
        double bestMs = 1.0e30;
        std::uint32_t rendered = 0;
        for (int repeat = 0; repeat < kRepeats; ++repeat)
        {
            module->reset();
            for (int block = 0; block < kWarmup; ++block)
                module->process(ctx, snapshots[block % 15].data(), outputs);
            const auto t0 = std::chrono::steady_clock::now();
            for (int block = 0; block < kBlocks; ++block)
                module->process(ctx, snapshots[block % 15].data(), outputs);
            const auto t1 = std::chrono::steady_clock::now();
            rendered = outputs[0].activeChannels;
            const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
            if (ms < bestMs) bestMs = ms;
        }
        std::printf("PLAITS_CHORD_LIMIT limit=%u voices=%u cpuPct=%.3f wallMs=%.3f\n",
                    static_cast<unsigned>(limit), static_cast<unsigned>(rendered),
                    bestMs / audioMs * 100.0, bestMs);
    }

    // Monofonia: con una sola voz pedida el limite no puede cambiar la salida,
    // porque solo recorta cuantas voces se procesan.
    const auto renderMono = [&](std::uint32_t limit, std::vector<float>& mono) {
        auto module = makeModule();
        if (!module) return false;
        module->prepare(sr, static_cast<std::uint32_t>(kSubBlockSize));
        module->reset();
        module->setPolyphonyLimit(limit);
        module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(kModel));
        module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
        module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
        module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);

        PortBus in[8]{};
        PortBus out[2]{};
        for (std::uint32_t p = 0; p < 5; ++p) in[p].activeChannels = 1;
        for (int block = 0; block < 200; ++block)
        {
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
            {
                in[0].data[0][i] = 0.0f; // nota 60
                in[1].data[0][i] = 1.0f; // puerta abierta
            }
            module->process(ctx, in, out);
            for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                mono.push_back(out[0].data[0][i]);
        }
        return true;
    };

    std::vector<float> monoFull;
    std::vector<float> monoLimited;
    if (!renderMono(kRequested, monoFull) || !renderMono(4u, monoLimited)) return;
    const std::size_t count = monoFull.size() < monoLimited.size() ? monoFull.size() : monoLimited.size();
    double maxDiff = monoFull.size() == monoLimited.size() ? 0.0 : 1.0e9;
    for (std::size_t i = 0; i < count; ++i)
    {
        const double diff = std::fabs(static_cast<double>(monoFull[i]) - monoLimited[i]);
        if (diff > maxDiff) maxDiff = diff;
    }
    std::printf("PLAITS_CHORD_MONO samples=%zu limitA=%u limitB=4 bitExact=%d maxAbsDiff=%.9f\n",
                count, static_cast<unsigned>(kRequested), maxDiff == 0.0 ? 1 : 0, maxDiff);
}

// Coste del interpolador anti-alias: el mismo motor y el mismo numero de voces
// a la rate interna (camino lineal) y a 44,1 kHz (sinc polifasico). A 44,1 kHz
// hay un 7,9 % menos de muestras por segundo, asi que el sobrecoste del sinc es
// medido44 - lineal * (44100 / 47872,34).
void plaitsResampleCostProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

#ifdef _WIN32
    pinBenchmarkThread();
#endif

    constexpr int kWarmup = 32;
    constexpr int kBlocks = 400;
    constexpr int kRepeats = 3;
    constexpr std::uint32_t kRequested = 16;

    struct Config
    {
        int model;
        std::uint32_t voices;
        const char* label;
    };
    // El acorde (modelo 14) se queda en su techo de 8 voces; el chip (modelo 0)
    // llega a 16 y sirve para medir la misma configuracion con 8 y con 16.
    const Config configs[] = {
        { 14, 16u, "chord" },
        { 0, 16u, "chip16" },
        { 0, 8u, "chip8" },
    };
    const double rates[] = { 47872.34, 44100.0 };

    std::vector<std::array<PortBus, 5>> snapshots(15);
    for (auto& snap : snapshots)
    {
        for (std::uint32_t p = 0; p < 5; ++p)
        {
            snap[p].activeChannels = kRequested;
            for (std::uint32_t ch = 0; ch < kRequested; ++ch)
                for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                    snap[p].data[ch][i] = (p == 1) ? 1.0f : 0.0f;
        }
    }

    std::printf("PLAITS_RESAMPLE_COST requestedVoices=%u blocks=%d\n",
                static_cast<unsigned>(kRequested), kBlocks);
    for (const Config& cfg : configs)
    {
        double cpu[2] = { 0.0, 0.0 };
        std::uint32_t renderedVoices = 0;
        for (int r = 0; r < 2; ++r)
        {
            const double sr = rates[r];
            auto module = std::dynamic_pointer_cast<MiPlaitsModule>(
                createWave1Module(spec::ModuleId::mi_plaits));
            if (!module) return;
            module->prepare(sr, static_cast<std::uint32_t>(kSubBlockSize));
            module->setParam(spec::ParamId::mi_plaits_model, static_cast<float>(cfg.model));
            module->setParam(spec::ParamId::mi_plaits_harmonics, 63.5f);
            module->setParam(spec::ParamId::mi_plaits_timbre, 76.2f);
            module->setParam(spec::ParamId::mi_plaits_morph, 50.8f);
            module->setPolyphonyLimit(cfg.voices);

            ProcessContext ctx{};
            ctx.sampleRate = sr;
            ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
            ctx.bpm = 120.0;
            const double audioMs = static_cast<double>(kBlocks)
                * static_cast<double>(kSubBlockSize) / sr * 1000.0;

            PortBus outputs[2]{};
            double bestMs = 1.0e30;
            for (int repeat = 0; repeat < kRepeats; ++repeat)
            {
                module->reset();
                for (int block = 0; block < kWarmup; ++block)
                    module->process(ctx, snapshots[block % 15].data(), outputs);
                const auto t0 = std::chrono::steady_clock::now();
                for (int block = 0; block < kBlocks; ++block)
                    module->process(ctx, snapshots[block % 15].data(), outputs);
                const auto t1 = std::chrono::steady_clock::now();
                const double ms = std::chrono::duration<double, std::milli>(t1 - t0).count();
                if (ms < bestMs) bestMs = ms;
            }
            renderedVoices = outputs[0].activeChannels;
            cpu[r] = bestMs / audioMs * 100.0;
            std::printf("PLAITS_RESAMPLE_COST rate=%.2f model=%d %s voices=%u cpuPct=%.3f wallMs=%.3f\n",
                        sr, cfg.model, cfg.label, static_cast<unsigned>(renderedVoices),
                        cpu[r], bestMs);
        }
        const double linear44 = cpu[0] * rates[1] / rates[0];
        std::printf("PLAITS_RESAMPLE_COST_DELTA model=%d %s voices=%u linearPct=%.3f scaled44Pct=%.3f sinc44Pct=%.3f sincExtraPct=%.3f\n",
                    cfg.model, cfg.label, static_cast<unsigned>(renderedVoices),
                    cpu[0], linear44, cpu[1], cpu[1] - linear44);
    }
}

// CPU and instance size for the six wave-28 modules, measured with 1 and 16
// active voices at 48 kHz / 16-sample blocks. Inputs are pre-rendered so the
// timed loop only runs module->process().
void wave28PerformanceProbe()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    const spec::ModuleId ids[] = {
        spec::ModuleId::mi_plaits,
        spec::ModuleId::mi_marbles,
        spec::ModuleId::mi_tides,
        spec::ModuleId::mi_warps,
        spec::ModuleId::mi_ripples,
        spec::ModuleId::mi_grids,
    };
    const char* const names[] = { "mi_plaits", "mi_marbles", "mi_tides",
                                  "mi_warps", "mi_ripples", "mi_grids" };
    const std::size_t stateBytes[] = {
        sizeof(MiPlaitsModule), sizeof(MiMarblesModule), sizeof(MiTidesModule),
        sizeof(MiWarpsModule), sizeof(MiRipplesModule), sizeof(MiGridsModule),
    };

    // Keep the measurement on one core at high priority so background load and
    // thread migration do not skew the numbers.
#ifdef _WIN32
    SetPriorityClass(GetCurrentProcess(), HIGH_PRIORITY_CLASS);
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_HIGHEST);
    SetThreadAffinityMask(GetCurrentThread(), static_cast<DWORD_PTR>(1) << 2);
#endif

    constexpr int kWarmupBlocks = 256;
    constexpr int kBlocks = 2000;
    constexpr int kRepeats = 5;
    constexpr std::uint32_t kCycleBlocks = 15; // 240 samples at 48 kHz
    const double audioMs = static_cast<double>(kBlocks) * static_cast<double>(kSubBlockSize)
        / 48000.0 * 1000.0;

    std::cout << "WAVE28_PERF blockSamples=" << kSubBlockSize
              << " sampleRate=48000 blocks=" << kBlocks
              << " repeats=" << kRepeats << "\n";
    for (std::size_t m = 0; m < 6; ++m)
        std::cout << "WAVE28_STATE module=" << names[m]
                  << " bytes=" << stateBytes[m] << "\n";

    ProcessContext ctx{};
    ctx.sampleRate = 48000.0;
    ctx.numSamples = static_cast<std::uint32_t>(kSubBlockSize);
    ctx.bpm = 120.0;

    for (const std::uint32_t voices : { 1u, 16u })
    {
        for (std::size_t m = 0; m < 6; ++m)
        {
            auto module = createWave1Module(ids[m]);
            if (!module) continue;
            module->prepare(48000.0, static_cast<std::uint32_t>(kSubBlockSize));

            // Fifteen pre-rendered blocks: gate/clock pulses every 240 samples,
            // 0.25 V on the CV inputs, the same signal on every voice channel.
            std::vector<std::array<PortBus, 8>> snapshots(kCycleBlocks);
            for (std::uint32_t s = 0; s < kCycleBlocks; ++s)
            {
                for (std::uint32_t p = 0; p < 8; ++p)
                {
                    snapshots[s][p].activeChannels = voices;
                    for (std::uint32_t ch = 0; ch < kMaxPolyVoices; ++ch)
                    {
                        for (std::uint32_t i = 0; i < kSubBlockSize; ++i)
                        {
                            const std::uint32_t t = s * kSubBlockSize + i;
                            snapshots[s][p].data[ch][i] = p < 2
                                ? (t < 8u ? 1.0f : 0.0f)
                                : 0.25f;
                        }
                    }
                }
            }

            PortBus outputs[4]{};
            double bestMs = 1.0e30;
            for (int repeat = 0; repeat < kRepeats; ++repeat)
            {
                module->reset();
                for (int block = 0; block < kWarmupBlocks; ++block)
                    module->process(ctx, snapshots[block % kCycleBlocks].data(), outputs);

                const auto t0 = std::chrono::steady_clock::now();
                for (int block = 0; block < kBlocks; ++block)
                    module->process(ctx, snapshots[block % kCycleBlocks].data(), outputs);
                const auto t1 = std::chrono::steady_clock::now();

                const double wallMs = std::chrono::duration<double, std::milli>(t1 - t0).count();
                if (wallMs < bestMs) bestMs = wallMs;
            }

            const double cpuPct = bestMs / audioMs * 100.0;
            std::cout << "WAVE28_PERF module=" << names[m]
                      << " voices=" << voices
                      << " stateBytes=" << stateBytes[m]
                      << " wallMs=" << bestMs
                      << " audioMs=" << audioMs
                      << " cpuPct=" << cpuPct
                      << " xRealtime=" << (audioMs / bestMs) << "\n";
        }
    }
}
} // namespace

int main()
{
    using namespace abd::axmod;
    using namespace abd::axmod::dsp;

    if (!wave12ZeroAllocProbe()) return 1;
    if (!wave13ZeroAllocProbe()) return 1;
    if (!wave14ZeroAllocProbe()) return 1;
    if (!wave15ZeroAllocProbe()) return 1;
    if (!wave16ZeroAllocProbe()) return 1;
    if (!wave17ZeroAllocProbe()) return 1;
    if (!wave18ZeroAllocProbe()) return 1;
    if (!wave19ZeroAllocProbe()) return 1;
    if (!wave20ZeroAllocProbe()) return 1;
    if (!wave21ZeroAllocProbe()) return 1;
    if (!wave22ZeroAllocProbe()) return 1;
    if (!wave23ZeroAllocProbe()) return 1;
    if (!wave24ZeroAllocProbe()) return 1;
    if (!wave25ZeroAllocProbe()) return 1;
    if (!wave26ZeroAllocProbe()) return 1;
    if (!wave27ZeroAllocProbe()) return 1;
    if (!wave28ZeroAllocProbe()) return 1;
    if (!wave33ZeroAllocProbe()) return 1;
    if (!wave34ZeroAllocProbe()) return 1;
    if (!wave38ZeroAllocProbe()) return 1;
    if (!brdsPortZeroAllocProbe()) return 1;
    if (!benchWave39ZeroAlloc()) return 1;
    plaitsResampleProbe();
    plaitsModelSweep();
    plaitsChordLimitProbe();
    plaitsResampleCostProbe();
    wave28PerformanceProbe();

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
