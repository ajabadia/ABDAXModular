#include "Modules/Wave18KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

// El objeto original avanza su contador una vez por ciclo de control; aqui el
// pulso cambia una vez por bloque de control, la misma cadencia que en el rack.
inline constexpr std::uint32_t kTickSamples = static_cast<std::uint32_t>(kSubBlockSize);

std::uint32_t blockSamples(const ProcessContext& ctx) noexcept
{
    return std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
}

float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}

bool risingEdge(float value, float previous) noexcept
{
    return value > 0.0f && previous <= 0.0f;
}

} // namespace

// ------------------------------------------------------------- Slew limiter ---

void SlewLimiterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SlewLimiterModule::reset() noexcept
{
    state_.fill(0.0f);
}

void SlewLimiterModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::slew_limiter_slew)
        slew_ = std::clamp(value, 0.0f, 1.0f);
}

void SlewLimiterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    // De 0,5 ms (casi transparente) a medio segundo (rampas muy lentas) para ir
    // del minimo al maximo de escala.
    const double seconds = 0.0005 + static_cast<double>(slew_) * static_cast<double>(slew_) * 0.5;
    const auto step = static_cast<float>(1.0 / (seconds * sampleRate_));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float state = state_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float x = readInput(inputs, 0, voice, i);
            const float delta = x - state;
            if (std::abs(delta) <= step)
                state = x;
            else
                state += (delta > 0.0f) ? step : -step;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(state);
        }
        state_[voice] = state;
    }
}

// -------------------------------------------------------------- Burst gate ---

void BurstGateModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void BurstGateModule::reset() noexcept
{
    state_.fill(0u);
    tick_.fill(0u);
    prevStart_.fill(0.0f);
    prevStop_.fill(0.0f);
}

void BurstGateModule::setParam(spec::ParamId, float) noexcept
{
}

void BurstGateModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;
    outputs[1].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        std::uint32_t state = state_[voice];
        std::uint32_t tick = tick_[voice];
        float previousStart = prevStart_[voice];
        float previousStop = prevStop_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float start = readInput(inputs, 0, voice, i);
            const float stop = readInput(inputs, 1, voice, i);
            const float pause = readInput(inputs, 2, voice, i);

            if (risingEdge(start, previousStart))
            {
                state = 1u;
                tick = 0u;
            }
            if (risingEdge(stop, previousStop))
            {
                state = 0u;
                tick = 0u;
            }
            previousStart = start;
            previousStop = stop;

            if (state > 0u && pause <= 0.0f)
            {
                ++tick;
                if (tick >= kTickSamples)
                {
                    tick = 0u;
                    ++state;
                }
            }

            outputs[0].data[voice][i] = ((state & 1u) != 0u) ? 1.0f : 0.0f;
            outputs[1].data[voice][i] = static_cast<float>(state >> 1);
        }

        state_[voice] = state;
        tick_[voice] = tick;
        prevStart_[voice] = previousStart;
        prevStop_[voice] = previousStop;
    }
}

// ------------------------------------------------------------ Step counter ---

void StepCounterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void StepCounterModule::reset() noexcept
{
    count_.fill(0);
    prevInc_.fill(0.0f);
    prevDec_.fill(0.0f);
    prevReset_.fill(0.0f);
}

void StepCounterModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::step_counter_maximum)
        maximum_ = std::clamp(static_cast<std::int32_t>(std::lround(value)), 1, 64);
}

void StepCounterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;
    outputs[1].activeChannels = channels;

    const std::int32_t maximum = std::max<std::int32_t>(1, maximum_);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        std::int32_t count = count_[voice];
        float previousInc = prevInc_[voice];
        float previousDec = prevDec_[voice];
        float previousReset = prevReset_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float inc = readInput(inputs, 0, voice, i);
            const float dec = readInput(inputs, 1, voice, i);
            const float reset = readInput(inputs, 2, voice, i);
            bool carry = false;

            if (risingEdge(inc, previousInc))
            {
                ++count;
                if (count >= maximum)
                {
                    count = 0;
                    carry = true;
                }
            }
            if (risingEdge(dec, previousDec))
            {
                --count;
                if (count < 0)
                {
                    count = maximum - 1;
                    carry = true;
                }
            }
            if (risingEdge(reset, previousReset))
                count = 0;

            previousInc = inc;
            previousDec = dec;
            previousReset = reset;

            outputs[0].data[voice][i] = static_cast<float>(count);
            outputs[1].data[voice][i] = carry ? 1.0f : 0.0f;
        }

        count_[voice] = count;
        prevInc_[voice] = previousInc;
        prevDec_[voice] = previousDec;
        prevReset_[voice] = previousReset;
    }
}

// ------------------------------------------------------------ Gate decoder ---

void GateDecoderModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void GateDecoderModule::reset() noexcept
{
}

void GateDecoderModule::setParam(spec::ParamId, float) noexcept
{
}

void GateDecoderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    for (std::uint16_t out = 0; out < 9; ++out)
        outputs[out].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float indexSignal = std::clamp(readInput(inputs, 0, voice, i), 0.0f, 1.0f);
            const int raw = static_cast<int>(indexSignal * 8.0f);
            const int selected = std::min(7, raw);
            for (std::uint16_t out = 0; out < 8; ++out)
                outputs[out].data[voice][i] = (static_cast<int>(out) == selected) ? 1.0f : 0.0f;
            // Cadena: el indice sobrante, normalizado, para encadenar decodificadores.
            const float chain = std::clamp(static_cast<float>(raw - 8) / 8.0f, 0.0f, 1.0f);
            outputs[8].data[voice][i] = chain;
        }
    }
}

// -------------------------------------------------------------------- Delta ---

void DeltaModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void DeltaModule::reset() noexcept
{
    previous_.fill(0.0f);
}

void DeltaModule::setParam(spec::ParamId, float) noexcept
{
}

void DeltaModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float previous = previous_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float x = readInput(inputs, 0, voice, i);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(x - previous);
            previous = x;
        }
        previous_[voice] = previous;
    }
}

} // namespace abd::axmod::dsp
