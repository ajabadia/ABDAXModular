#include "Modules/Wave17KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

inline constexpr double kTwoPi = 6.28318530717958647692;
// Polinomio maximal de 16 bits x^16 + x^5 + x^3 + x^2 + 1, en la forma que
// encaja con el desplazamiento a la derecha: incluye el bit de salida, asi que
// el registro no se queda bloqueado en cero.
inline constexpr std::uint32_t kLfsrSeqTaps = 0x002Du;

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

std::uint32_t parityOf(std::uint32_t value) noexcept
{
    value ^= value >> 16;
    value ^= value >> 8;
    value ^= value >> 4;
    value ^= value >> 2;
    value ^= value >> 1;
    return value & 1u;
}

double dbToGain(double db) noexcept
{
    return std::pow(10.0, db / 40.0);
}

// Coeficiente de suavizado exponencial para un tiempo en milisegundos.
double smoothingCoef(double ms, double sampleRate) noexcept
{
    const double tau = std::max(0.0005, ms / 1000.0);
    return 1.0 - std::exp(-1.0 / (tau * sampleRate));
}

struct BiquadCoefficients
{
    double b0 = 1.0, b1 = 0.0, b2 = 0.0, a1 = 0.0, a2 = 0.0;
};

BiquadCoefficients makePeak(double hz, double q, double db, double sampleRate) noexcept
{
    const double a = dbToGain(db);
    const double w0 = kTwoPi * std::clamp(hz, 20.0, sampleRate * 0.45) / sampleRate;
    const double cw = std::cos(w0);
    const double alpha = std::sin(w0) / (2.0 * std::max(0.1, q));
    const double a0 = 1.0 + alpha / a;
    BiquadCoefficients c;
    c.b0 = (1.0 + alpha * a) / a0;
    c.b1 = (-2.0 * cw) / a0;
    c.b2 = (1.0 - alpha * a) / a0;
    c.a1 = (-2.0 * cw) / a0;
    c.a2 = (1.0 - alpha / a) / a0;
    return c;
}

BiquadCoefficients makeLowShelf(double hz, double db, double sampleRate) noexcept
{
    const double a = dbToGain(db);
    const double w0 = kTwoPi * std::clamp(hz, 20.0, sampleRate * 0.45) / sampleRate;
    const double cw = std::cos(w0);
    const double beta = 2.0 * std::sqrt(a) * (std::sin(w0) / std::sqrt(2.0));
    const double ap = a + 1.0;
    const double am = a - 1.0;
    const double a0 = ap + am * cw + beta;
    BiquadCoefficients c;
    c.b0 = (a * (ap - am * cw + beta)) / a0;
    c.b1 = (2.0 * a * (am - ap * cw)) / a0;
    c.b2 = (a * (ap - am * cw - beta)) / a0;
    c.a1 = (-2.0 * (am + ap * cw)) / a0;
    c.a2 = (ap + am * cw - beta) / a0;
    return c;
}

BiquadCoefficients makeHighShelf(double hz, double db, double sampleRate) noexcept
{
    const double a = dbToGain(db);
    const double w0 = kTwoPi * std::clamp(hz, 20.0, sampleRate * 0.45) / sampleRate;
    const double cw = std::cos(w0);
    const double beta = 2.0 * std::sqrt(a) * (std::sin(w0) / std::sqrt(2.0));
    const double ap = a + 1.0;
    const double am = a - 1.0;
    const double a0 = ap - am * cw + beta;
    BiquadCoefficients c;
    c.b0 = (a * (ap + am * cw + beta)) / a0;
    c.b1 = (-2.0 * a * (am + ap * cw)) / a0;
    c.b2 = (a * (ap + am * cw - beta)) / a0;
    c.a1 = (2.0 * (am - ap * cw)) / a0;
    c.a2 = (ap - am * cw - beta) / a0;
    return c;
}

} // namespace

// ------------------------------------------------------------- LFSR sequencer ---

void LfsrSeqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void LfsrSeqModule::reset() noexcept
{
    state_.fill(1u);
    prevTrig_.fill(0.0f);
    prevReset_.fill(0.0f);
    prevLoad_.fill(0.0f);
}

void LfsrSeqModule::setParam(spec::ParamId, float) noexcept
{
}

void LfsrSeqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        std::uint32_t state = state_[voice];
        float previousTrig = prevTrig_[voice];
        float previousReset = prevReset_[voice];
        float previousLoad = prevLoad_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trigger = readInput(inputs, 0, voice, i);
            const float resetIn = readInput(inputs, 1, voice, i);
            const float loadIn = readInput(inputs, 3, voice, i);

            if (risingEdge(resetIn, previousReset))
                state = 1u;

            if (risingEdge(loadIn, previousLoad))
            {
                const float value = std::clamp(readInput(inputs, 2, voice, i), 0.0f, 1.0f);
                const auto loaded = static_cast<std::uint32_t>(value * 65534.0f) + 1u;
                state = (loaded == 0u) ? 1u : loaded;
            }

            if (risingEdge(trigger, previousTrig))
            {
                const std::uint32_t bit = parityOf(state & kLfsrSeqTaps);
                state = (state >> 1) | (bit << 15);
            }

            previousTrig = trigger;
            previousReset = resetIn;
            previousLoad = loadIn;
            outputs[0].data[voice][i] = ((state & 1u) != 0u) ? 1.0f : 0.0f;
        }

        state_[voice] = state;
        prevTrig_[voice] = previousTrig;
        prevReset_[voice] = previousReset;
        prevLoad_[voice] = previousLoad;
    }
}

// -------------------------------------------------------------- Mixer 8 to 1 ---

void Mixer8Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void Mixer8Module::reset() noexcept
{
    gain_.fill(0.5f);
}

void Mixer8Module::setParam(spec::ParamId param, float value) noexcept
{
    const float gain = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::mixer_8_gain_1: gain_[0] = gain; break;
        case spec::ParamId::mixer_8_gain_2: gain_[1] = gain; break;
        case spec::ParamId::mixer_8_gain_3: gain_[2] = gain; break;
        case spec::ParamId::mixer_8_gain_4: gain_[3] = gain; break;
        case spec::ParamId::mixer_8_gain_5: gain_[4] = gain; break;
        case spec::ParamId::mixer_8_gain_6: gain_[5] = gain; break;
        case spec::ParamId::mixer_8_gain_7: gain_[6] = gain; break;
        case spec::ParamId::mixer_8_gain_8: gain_[7] = gain; break;
        default: break;
    }
}

void Mixer8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 9);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            double sum = static_cast<double>(readInput(inputs, 0, voice, i));
            for (std::uint16_t channel = 0; channel < 8; ++channel)
            {
                const double in = static_cast<double>(readInput(inputs, static_cast<std::uint16_t>(channel + 1), voice, i));
                sum += in * static_cast<double>(gain_[channel]);
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(sum));
        }
    }
}

// ------------------------------------------------------- Smoothed demultiplexer ---

void Demux8Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void Demux8Module::reset() noexcept
{
    for (auto& voice : level_)
        voice.fill(0.0f);
}

void Demux8Module::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::demux_8_rise)
        riseMs_ = std::clamp(value, 1.0f, 2000.0f);
    else if (param == spec::ParamId::demux_8_fall)
        fallMs_ = std::clamp(value, 1.0f, 2000.0f);
}

void Demux8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 10);
    for (std::uint16_t out = 0; out < 8; ++out)
        outputs[out].activeChannels = channels;

    const double rise = smoothingCoef(static_cast<double>(riseMs_), sampleRate_);
    const double fall = smoothingCoef(static_cast<double>(fallMs_), sampleRate_);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto levels = level_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float select = std::clamp(readInput(inputs, 9, voice, i), 0.0f, 1.0f);
            const int selected = std::min(7, static_cast<int>(select * 8.0f));
            const float source = readInput(inputs, 0, voice, i);

            for (std::uint16_t out = 0; out < 8; ++out)
            {
                const float fallback = readInput(inputs, static_cast<std::uint16_t>(out + 1), voice, i);
                const float target = (static_cast<int>(out) == selected) ? source : fallback;
                const double coef = (target > levels[out]) ? rise : fall;
                levels[out] += static_cast<float>((static_cast<double>(target) - static_cast<double>(levels[out])) * coef);
                outputs[out].data[voice][i] = PortBus::sanitizeSample(levels[out]);
            }
        }
        level_[voice] = levels;
    }
}

// -------------------------------------------------------------- Graphic EQ 5 ---

void GraphicEqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    gainDb_.fill(0.0f);
    reset();
}

void GraphicEqModule::reset() noexcept
{
    for (auto& voice : state_)
        voice.fill(0.0);
}

void GraphicEqModule::setParam(spec::ParamId param, float value) noexcept
{
    const float db = std::clamp(value, -9.0f, 9.0f);
    switch (param)
    {
        case spec::ParamId::graphic_eq_low: gainDb_[0] = db; break;
        case spec::ParamId::graphic_eq_low_mid: gainDb_[1] = db; break;
        case spec::ParamId::graphic_eq_mid: gainDb_[2] = db; break;
        case spec::ParamId::graphic_eq_high_mid: gainDb_[3] = db; break;
        case spec::ParamId::graphic_eq_high: gainDb_[4] = db; break;
        default: break;
    }
}

void GraphicEqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    BiquadCoefficients coefficients[kBands] = {
        makeLowShelf(100.0, static_cast<double>(gainDb_[0]), sampleRate_),
        makePeak(300.0, 0.9, static_cast<double>(gainDb_[1]), sampleRate_),
        makePeak(1000.0, 0.9, static_cast<double>(gainDb_[2]), sampleRate_),
        makePeak(3500.0, 0.9, static_cast<double>(gainDb_[3]), sampleRate_),
        makeHighShelf(6000.0, static_cast<double>(gainDb_[4]), sampleRate_),
    };

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto memory = state_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            double sample = static_cast<double>(readInput(inputs, 0, voice, i));
            for (int band = 0; band < kBands; ++band)
            {
                // Forma directa II transpuesta: dos estados por banda.
                const BiquadCoefficients& c = coefficients[band];
                double& z1 = memory[static_cast<std::size_t>(band * 2)];
                double& z2 = memory[static_cast<std::size_t>(band * 2 + 1)];
                const double y = c.b0 * sample + z1;
                z1 = c.b1 * sample - c.a1 * y + z2;
                z2 = c.b2 * sample - c.a2 * y;
                sample = y;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(sample));
        }
        state_[voice] = memory;
    }
}

// ------------------------------------------------------------- Allpass section ---

void AllpassSectionModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void AllpassSectionModule::reset() noexcept
{
    inputLine_.fill(0.0f);
    outputLine_.fill(0.0f);
    write_ = 0;
}

void AllpassSectionModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::allpass_section_g)
        gain_ = std::clamp(value, 0.0f, 0.95f);
    else if (param == spec::ParamId::allpass_section_delay)
        delayMs_ = std::clamp(value, 1.0f, 200.0f);
}

void AllpassSectionModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    const double seconds = static_cast<double>(delayMs_) / 1000.0;
    const auto delaySamples = static_cast<std::uint32_t>(
        std::clamp(seconds * sampleRate_, 1.0, static_cast<double>(kMaxSamples - 1)));
    const float gain = gain_;

    // Celda mono: una sola linea de retardo, alimentada por la voz 0 y copiada a
    // todas las voces de salida. Asi dos notas simultaneas nunca comparten estado.
    std::array<float, kSubBlockSize> mono{};
    for (std::uint32_t i = 0; i < n; ++i)
    {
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
        for (std::uint32_t i = 0; i < n; ++i)
            outputs[0].data[voice][i] = mono[i];
}

} // namespace abd::axmod::dsp
