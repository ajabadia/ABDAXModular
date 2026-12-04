#include "Modules/Wave19KsolotiModules.h"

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

// Resto de polyBLEP para suavizar los saltos de una onda cuadrada.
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

double bandLimitedSquare(double phase, double increment) noexcept
{
    double value = (phase < 0.5) ? 1.0 : -1.0;
    value += polyBlep(phase, increment);
    double shifted = phase + 0.5;
    if (shifted >= 1.0) shifted -= 1.0;
    value -= polyBlep(shifted, increment);
    return value;
}

double hzFromNote(double note) noexcept
{
    return 440.0 * std::exp2((note - 69.0) / 12.0);
}

// Coeficiente de una rampa exponencial para un tiempo en segundos.
double timeCoef(double seconds, double sampleRate) noexcept
{
    const double tau = std::max(0.0005, seconds);
    return 1.0 - std::exp(-1.0 / (tau * sampleRate));
}

} // namespace

// ------------------------------------------------------------- Triangle VCO ---

void TriVcoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void TriVcoModule::reset() noexcept
{
    phase_.fill(0.0);
    triangle_.fill(0.0);
}

void TriVcoModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::tri_vco_pitch)
        semitones_ = std::clamp(value, -24.0f, 24.0f);
}

void TriVcoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        double triangle = triangle_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(semitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double increment = std::clamp(hzFromNote(note) / sampleRate_, 0.0, 0.45);
            const double square = bandLimitedSquare(phase, increment);

            // La triangular es la integral de la cuadrada; la fuga evita que la
            // continua se vaya acumulando entre notas.
            triangle += 4.0 * increment * square;
            triangle *= 0.9995;
            triangle = std::clamp(triangle, -1.0, 1.0);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(triangle));

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
        triangle_[voice] = triangle;
    }
}

// ------------------------------------------------------------- Sync square ---

void SyncSquareModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SyncSquareModule::reset() noexcept
{
    phase_.fill(0.0);
    prevSync_.fill(0.0f);
}

void SyncSquareModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::sync_square_pitch)
        semitones_ = std::clamp(value, -24.0f, 24.0f);
}

void SyncSquareModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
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

            const double note = 60.0 + static_cast<double>(semitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double increment = std::clamp(hzFromNote(note) / sampleRate_, 0.0, 0.45);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                static_cast<float>(bandLimitedSquare(phase, increment)));

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
        prevSync_[voice] = prevSync;
    }
}

// ------------------------------------------------------------- Looping ADSR ---

void LoopEnvModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void LoopEnvModule::reset() noexcept
{
    stage_.fill(Stage::idle);
    value_.fill(0.0f);
    prevGate_.fill(0.0f);
}

void LoopEnvModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::loop_env_attack: attack_ = std::clamp(value, 0.001f, 10.0f); break;
        case spec::ParamId::loop_env_decay: decay_ = std::clamp(value, 0.001f, 10.0f); break;
        case spec::ParamId::loop_env_sustain: sustain_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::loop_env_release: release_ = std::clamp(value, 0.001f, 15.0f); break;
        default: break;
    }
}

void LoopEnvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;

    const double attackCoef = timeCoef(attack_, sampleRate_);
    const double decayCoef = timeCoef(decay_, sampleRate_);
    const double releaseCoef = timeCoef(release_, sampleRate_);
    const float sustain = sustain_;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        Stage stage = stage_[voice];
        float value = value_[voice];
        float prevGate = prevGate_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float gate = readInput(inputs, 0, voice, i);
            const float loop = readInput(inputs, 1, voice, i);
            const bool gateHigh = gate > 0.5f;

            if (gateHigh && prevGate <= 0.5f)
            {
                stage = Stage::attack;
            }
            else if (!gateHigh && prevGate > 0.5f)
            {
                stage = Stage::release;
            }
            prevGate = gate;

            switch (stage)
            {
                case Stage::attack:
                    value += (1.0f - value) * static_cast<float>(attackCoef);
                    if (value >= 0.999f)
                    {
                        value = 1.0f;
                        stage = Stage::decay;
                    }
                    break;
                case Stage::decay:
                    value += (sustain - value) * static_cast<float>(decayCoef);
                    if (std::abs(value - sustain) < 0.002f)
                    {
                        value = sustain;
                        stage = Stage::sustain;
                    }
                    break;
                case Stage::sustain:
                    // Con LOOP arriba la envolvente vuelve a atacar en cuanto llega
                    // al nivel de sostenimiento y el ciclo se repite solo.
                    if (loop > 0.5f && gateHigh) stage = Stage::attack;
                    break;
                case Stage::release:
                    value += (0.0f - value) * static_cast<float>(releaseCoef);
                    if (value < 0.0005f)
                    {
                        value = 0.0f;
                        stage = Stage::idle;
                    }
                    break;
                case Stage::idle:
                default:
                    value = 0.0f;
                    break;
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(value);
        }

        stage_[voice] = stage;
        value_[voice] = value;
        prevGate_[voice] = prevGate;
    }
}

// ------------------------------------------------------------ Gaussian noise ---

void NoiseGaussModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void NoiseGaussModule::reset() noexcept
{
    counter_ = 0u;
    for (std::uint32_t voice = 0; voice < kMaxPolyVoices; ++voice)
    {
        for (std::uint32_t i = 0; i < 8; ++i)
            seeds_[voice][i] = 0x21c32332u + (voice * 8u + i) * 0x9e3779b9u + (counter_ * 0x85ebca6bu);
    }
    ++counter_;
}

void NoiseGaussModule::setParam(spec::ParamId, float) noexcept
{
}

void NoiseGaussModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 0);
    outputs[0].activeChannels = channels;

    // Ocho generadores sumados: la suma de uniformes se parece a una campana.
    constexpr float kNorm = 1.0f / 134217728.0f; // 2^27

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            std::int32_t sum = 0;
            for (std::uint32_t g = 0; g < 8; ++g)
            {
                std::uint32_t& seed = seeds_[voice][g];
                seed = seed * 196314165u + 907633515u;
                sum += static_cast<std::int32_t>(seed) >> 7;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(sum) * kNorm);
        }
    }
}

// ---------------------------------------------------------------- Sine LFO ---

void LfoSineModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void LfoSineModule::reset() noexcept
{
    phase_.fill(0.0);
    prevReset_.fill(0.0f);
}

void LfoSineModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::lfo_sine_rate)
        rate_ = std::clamp(value, 0.02f, 40.0f);
}

void LfoSineModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        float prevReset = prevReset_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float reset = readInput(inputs, 1, voice, i);
            if (reset > 0.5f && prevReset <= 0.5f)
            {
                const float startPhase = std::clamp(readInput(inputs, 2, voice, i), 0.0f, 1.0f);
                phase = static_cast<double>(startPhase);
            }
            prevReset = reset;

            const double octaves = static_cast<double>(readInput(inputs, 0, voice, i));
            const double hz = static_cast<double>(rate_) * std::exp2(octaves);
            const double increment = std::clamp(hz / sampleRate_, 0.0, 0.45);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                static_cast<float>(std::sin(kTwoPi * phase)));

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
        prevReset_[voice] = prevReset;
    }
}

} // namespace abd::axmod::dsp
