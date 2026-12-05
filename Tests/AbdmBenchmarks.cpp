#include "Core/CompiledGraph.h"
#include "Core/GraphEngine.h"
#include "Modules/Wave1Modules.h"

#include <atomic>
#include <chrono>
#include <cmath>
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
