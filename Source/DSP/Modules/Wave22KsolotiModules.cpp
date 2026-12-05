#include "Modules/Wave22KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

bool isHigh(float value) noexcept { return value > 0.5f; }

// Tiempo de un bloque de control en segundos (k-rate del objeto original).
double blockSeconds(const ProcessContext& ctx, std::uint32_t samples) noexcept
{
    const double rate = (ctx.sampleRate > 1000.0) ? ctx.sampleRate : 48000.0;
    return static_cast<double>(samples) / rate;
}

} // namespace

// ------------------------------------------------------------ Leaky integrator ---

void LeakyIntegratorModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void LeakyIntegratorModule::reset() noexcept { value_.fill(0.0f); }

void LeakyIntegratorModule::setParam(spec::ParamId, float) noexcept {}

void LeakyIntegratorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        // El objeto original suma a ritmo de control y se descarga 1/16384 por bloque.
        float value = value_[voice] + readInput(inputs, 0, voice, 0);
        value -= value * (1.0f / 16384.0f);
        value = std::clamp(PortBus::sanitizeSample(value), -1.0f, 1.0f);
        value_[voice] = value;
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[voice][i] = value;
    }
}

// ------------------------------------------------------------------- CV wrap ---

void CvWrapModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void CvWrapModule::reset() noexcept {}

void CvWrapModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::cv_wrap_bits) bits_ = std::clamp(value, 0.0f, 27.0f);
}

void CvWrapModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);
    const float scale = std::exp2(bits_);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            // (valor << bits) & mascara positiva: el resto de la division por 1.0.
            const float scaled = readInput(inputs, 0, voice, i) * scale;
            float wrapped = scaled - std::floor(scaled);
            if (!(wrapped >= 0.0f) || wrapped >= 1.0f) wrapped = 0.0f;
            outputs[0].data[voice][i] = wrapped;
        }
    }
}

// ---------------------------------------------------------------- Pulse timer ---

void PulseTimerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void PulseTimerModule::reset() noexcept
{
    ticks_.fill(0);
    latched_.fill(0.0f);
    running_.fill(false);
    startHigh_.fill(false);
    stopHigh_.fill(false);
}

void PulseTimerModule::setParam(spec::ParamId, float) noexcept {}

void PulseTimerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);
    const float perTick = static_cast<float>(blockSeconds(ctx, n));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const bool startNow = isHigh(readInput(inputs, 0, voice, 0));
        const bool stopNow = isHigh(readInput(inputs, 1, voice, 0));

        if (startNow && !startHigh_[voice])
        {
            ticks_[voice] = 0;
            running_[voice] = true;
        }
        if (stopNow && !stopHigh_[voice] && running_[voice])
            latched_[voice] = static_cast<float>(ticks_[voice]) * perTick;

        startHigh_[voice] = startNow;
        stopHigh_[voice] = stopNow;
        ticks_[voice] = std::min<std::uint32_t>(ticks_[voice] + 1u, 1u << 24);

        const float out = latched_[voice];
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[voice][i] = out;
    }
}

// ------------------------------------------------------------------ Allpass CV ---

void AllpassCvModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void AllpassCvModule::reset() noexcept
{
    inputLine_.fill(0.0f);
    outputLine_.fill(0.0f);
    write_ = 0;
}

void AllpassCvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::allpass_cv_delay) delayMs_ = std::clamp(value, 1.0f, 200.0f);
}

void AllpassCvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    const double seconds = static_cast<double>(delayMs_) / 1000.0;
    const auto delaySamples = static_cast<std::uint32_t>(
        std::clamp(seconds * sampleRate_, 1.0, static_cast<double>(kMaxSamples - 1)));

    // Celda mono, como la del objeto original: la voz 0 alimenta la linea y el
    // resultado se copia a todas las voces conectadas.
    std::array<float, kSubBlockSize> mono{};
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float gain = std::clamp(readInput(inputs, 1, 0, i), 0.0f, 0.95f);
        const float x = readInput(inputs, 0, 0, i);
        const std::uint32_t readIndex = (write_ + kMaxSamples - delaySamples) % kMaxSamples;
        const float delayedIn = inputLine_[readIndex];
        const float delayedOut = outputLine_[readIndex];
        const float y = PortBus::sanitizeSample(-gain * x + delayedIn + gain * delayedOut);
        inputLine_[write_] = x;
        outputLine_[write_] = y;
        write_ = (write_ + 1u) % kMaxSamples;
        mono[i] = y;
    }

    for (std::uint32_t voice = 0; voice < channels; ++voice)
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[voice][i] = mono[i];
}

// ----------------------------------------------------------------- Polarizer ---

void PolarizerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void PolarizerModule::reset() noexcept {}

void PolarizerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::polarizer_inv) invert_ = std::clamp(value, -1.0f, 1.0f);
}

void PolarizerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float amount = std::clamp(invert_ + readInput(inputs, 1, voice, i), -1.0f, 1.0f);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(readInput(inputs, 0, voice, i) * amount);
        }
    }
}

// ------------------------------------------------------------- Pulse stretcher ---

void PulseStretchModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void PulseStretchModule::reset() noexcept
{
    remaining_.fill(0.0f);
    trigHigh_.fill(false);
}

void PulseStretchModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::pulse_stretch_length) length_ = std::clamp(value, 0.001f, 4.0f);
}

void PulseStretchModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);
    const float seconds = static_cast<float>(blockSeconds(ctx, n));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const bool trigNow = isHigh(readInput(inputs, 0, voice, 0));
        if (trigNow && !trigHigh_[voice]) remaining_[voice] = length_;
        trigHigh_[voice] = trigNow;

        const float gate = remaining_[voice] > 0.0f ? 1.0f : 0.0f;
        remaining_[voice] = std::max(0.0f, remaining_[voice] - seconds);
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[voice][i] = gate;
    }
}

// ------------------------------------------------------------------- HD env ---

void HdEnvModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void HdEnvModule::reset() noexcept { value_.fill(0.0f); }

void HdEnvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::hd_env_decay) decay_ = std::clamp(value, 0.005f, 8.0f);
}

void HdEnvModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float value = value_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool gate = isHigh(readInput(inputs, 0, voice, i));
            if (gate)
            {
                value = 1.0f;
            }
            else
            {
                // El CV de decaimiento alarga o acorta el tiempo en +/-4 octavas.
                const float module = std::exp2(-std::clamp(readInput(inputs, 1, voice, i), -1.0f, 1.0f) * 4.0f);
                const float seconds = std::clamp(decay_ * module, 0.005f, 16.0f);
                value = std::max(0.0f, value - static_cast<float>(1.0 / (static_cast<double>(seconds) * sampleRate_)));
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(value);
        }
        value_[voice] = value;
    }
}

// --------------------------------------------------------------- CV accumulator ---

void CvAccumulatorModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void CvAccumulatorModule::reset() noexcept
{
    total_.fill(0.0f);
    trigHigh_.fill(false);
    resetHigh_.fill(false);
}

void CvAccumulatorModule::setParam(spec::ParamId, float) noexcept {}

void CvAccumulatorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const bool addNow = isHigh(readInput(inputs, 1, voice, 0));
        const bool resetNow = isHigh(readInput(inputs, 2, voice, 0));

        if (addNow && !trigHigh_[voice])
            total_[voice] = std::clamp(total_[voice] + readInput(inputs, 0, voice, 0), -1.0f, 1.0f);
        if (resetNow && !resetHigh_[voice]) total_[voice] = 0.0f;

        trigHigh_[voice] = addNow;
        resetHigh_[voice] = resetNow;

        const float out = total_[voice];
        for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[voice][i] = out;
    }
}

} // namespace abd::axmod::dsp
