#include "Modules/Wave15KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

inline constexpr double kTwoPi = 6.28318530717958647692;

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

double frequencyFromNote(double note, double sampleRate) noexcept
{
    const double hz = 440.0 * std::exp2((note - 69.0) / 12.0);
    return std::clamp(hz / sampleRate, 0.0, 0.45);
}

// PolyBLEP residual used to band-limit the saw discontinuities.
double polyBlep(double t, double dt) noexcept
{
    if (dt <= 0.0) return 0.0;
    if (t < dt)
    {
        const double x = t / dt;
        return x + x - x * x - 1.0;
    }
    if (t > 1.0 - dt)
    {
        const double x = (t - 1.0) / dt;
        return x * x + x + x + 1.0;
    }
    return 0.0;
}

double sawSample(double phase, double increment) noexcept
{
    return (2.0 * phase - 1.0) - polyBlep(phase, increment);
}

} // namespace

// --------------------------------------------------------------- Supersaw ---

void SupersawModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SupersawModule::reset() noexcept
{
    for (auto& voice : phase_)
        voice.fill(0.0);
}

void SupersawModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::supersaw_pitch)
        coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
    else if (param == spec::ParamId::supersaw_detune)
        detune_ = std::clamp(value, 0.0f, 1.0f);
}

void SupersawModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;

    constexpr double spread[kSaws] {-1.0, -0.66, -0.34, 0.0, 0.34, 0.66, 1.0};

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& phases = phase_[voice];
        float* out = outputs[0].data[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(coarseSemitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double detune = std::clamp(
                static_cast<double>(detune_) + static_cast<double>(readInput(inputs, 1, voice, i)),
                0.0, 1.0);
            const double cents = detune * 50.0;

            double sum = 0.0;
            for (int saw = 0; saw < kSaws; ++saw)
            {
                const double increment = frequencyFromNote(note + spread[saw] * cents / 100.0, sampleRate_);
                double& phase = phases[static_cast<std::size_t>(saw)];
                sum += sawSample(phase, increment);
                phase += increment;
                if (phase >= 1.0) phase -= std::floor(phase);
            }
            out[i] = PortBus::sanitizeSample(static_cast<float>(sum * (0.9 / kSaws)));
        }
    }
}

// -------------------------------------------------------------- Quad sine ---

void QuadSineModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void QuadSineModule::reset() noexcept
{
    phase_.fill(0.0);
}

void QuadSineModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::quad_sine_pitch)
        coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
}

void QuadSineModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 4, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(coarseSemitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0
                                + static_cast<double>(readInput(inputs, 1, voice, i)) * 12.0;
            const double increment = frequencyFromNote(note, sampleRate_);

            for (std::uint32_t offset = 0; offset < 4; ++offset)
            {
                const double shifted = phase + static_cast<double>(offset) * 0.25;
                outputs[offset].data[voice][i] = PortBus::sanitizeSample(
                    static_cast<float>(std::sin(kTwoPi * shifted)));
            }

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
    }
}

// --------------------------------------------------------- Schmitt trigger ---

void SchmittTriggerModule::prepare(double, std::uint32_t) noexcept
{
    reset();
}

void SchmittTriggerModule::reset() noexcept
{
    high_.fill(false);
}

void SchmittTriggerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::schmitt_trigger_hysteresis)
        hysteresis_ = std::clamp(value, 0.0f, 1.0f);
}

void SchmittTriggerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;
    const float band = 0.5f * hysteresis_;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        bool high = high_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in = readInput(inputs, 0, voice, i);
            if (!high && in > band) high = true;
            else if (high && in < -band) high = false;
            outputs[0].data[voice][i] = high ? 1.0f : -1.0f;
        }
        high_[voice] = high;
    }
}

// ----------------------------------------------------------- Multimode SVF ---

void MultimodeSvfModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void MultimodeSvfModule::reset() noexcept
{
    ic1_.fill(0.0);
    ic2_.fill(0.0);
}

void MultimodeSvfModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::multimode_svf_cutoff)
        cutoff_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::multimode_svf_resonance)
        resonance_ = std::clamp(value, 0.0f, 1.0f);
}

void MultimodeSvfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 3, channels);

    const double maxHz = sampleRate_ * 0.45;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double ic1 = ic1_[voice];
        double ic2 = ic2_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double cutoff = std::clamp(
                static_cast<double>(cutoff_) + static_cast<double>(readInput(inputs, 1, voice, i)),
                0.0, 1.0);
            const double reso = std::clamp(
                static_cast<double>(resonance_) + static_cast<double>(readInput(inputs, 2, voice, i)),
                0.0, 1.0);
            const double hz = std::clamp(20.0 * std::exp2(cutoff * 10.0), 20.0, maxHz);
            const double g = std::tan(3.14159265358979323846 * hz / sampleRate_);
            const double k = 1.0 / (0.5 + reso * 19.5);

            const double v0 = static_cast<double>(readInput(inputs, 0, voice, i));
            const double a1 = 1.0 / (1.0 + g * (g + k));
            const double a2 = g * a1;
            const double a3 = g * a2;
            const double v3 = v0 - ic2;
            const double v1 = a1 * ic1 + a2 * v3;
            const double v2 = ic2 + a2 * ic1 + a3 * v3;
            ic1 = 2.0 * v1 - ic1;
            ic2 = 2.0 * v2 - ic2;

            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(v2));
            outputs[1].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(v1));
            outputs[2].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(v0 - k * v1 - v2));
        }
        ic1_[voice] = ic1;
        ic2_[voice] = ic2;
    }
}

// --------------------------------------------------------------- Sync saw ---

void SyncSawModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SyncSawModule::reset() noexcept
{
    phase_.fill(0.0);
    prevSync_.fill(0.0f);
}

void SyncSawModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::sync_saw_pitch)
        coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
}

void SyncSawModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        float prevSync = prevSync_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float sync = readInput(inputs, 1, voice, i);
            if (sync > 0.0f && prevSync <= 0.0f) phase = 0.0;
            prevSync = sync;

            const double note = 60.0 + static_cast<double>(coarseSemitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double increment = frequencyFromNote(note, sampleRate_);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                static_cast<float>(sawSample(phase, increment)));

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
        prevSync_[voice] = prevSync;
    }
}

} // namespace abd::axmod::dsp
