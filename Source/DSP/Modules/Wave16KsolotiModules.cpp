#include "Modules/Wave16KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

inline constexpr double kTwoPi = 6.28318530717958647692;
inline constexpr std::uint32_t kLfsrPolynomial = 0x8Eu;
inline constexpr std::int32_t kLfsrBurstSamples = 255;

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

// Tiempo en muestras para los retardos y las duraciones de puerta.
std::int32_t samplesFromSeconds(double seconds, double sampleRate) noexcept
{
    const double clamped = std::clamp(seconds, 0.0005, 2.0);
    const double samples = clamped * sampleRate;
    return static_cast<std::int32_t>(std::clamp(samples, 1.0, sampleRate * 2.0));
}

double whiteFrom(std::uint32_t& seed) noexcept
{
    seed = seed * 196314165u + 907633515u;
    const std::int32_t value = static_cast<std::int32_t>(seed) >> 7;
    return static_cast<double>(value) / 16777216.0;
}

} // namespace

// ------------------------------------------------------------ Notch filter ---

void NotchFilterModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void NotchFilterModule::reset() noexcept
{
    for (auto& voice : state_)
        voice.fill(0.0);
}

void NotchFilterModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::notch_filter_pitch)
        pitch_ = std::clamp(value, -24.0f, 24.0f);
    else if (param == spec::ParamId::notch_filter_reso)
        resonance_ = std::clamp(value, 0.0f, 1.0f);
}

void NotchFilterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    const double hz = std::clamp(440.0 * std::exp2(((60.0 + static_cast<double>(pitch_)) - 69.0) / 12.0),
                                 20.0, sampleRate_ * 0.45);
    const double q = 0.5 + static_cast<double>(resonance_) * 19.5;
    const double w0 = kTwoPi * hz / sampleRate_;
    const double cw = std::cos(w0);
    const double alpha = std::sin(w0) / (2.0 * q);
    const double a0 = 1.0 + alpha;
    const double b0 = 1.0 / a0;
    const double b1 = -2.0 * cw / a0;
    const double b2 = b0;
    const double a1 = -2.0 * cw / a0;
    const double a2 = (1.0 - alpha) / a0;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& memory = state_[voice];
        double x1 = memory[0];
        double x2 = memory[1];
        double y1 = memory[2];
        double y2 = memory[3];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double x = static_cast<double>(readInput(inputs, 0, voice, i));
            const double y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
            x2 = x1;
            x1 = x;
            y2 = y1;
            y1 = y;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(y));
        }
        memory[0] = x1;
        memory[1] = x2;
        memory[2] = y1;
        memory[3] = y2;
    }
}

// -------------------------------------------------------------- Pink noise ---

void PinkNoiseModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void PinkNoiseModule::reset() noexcept
{
    rows_.fill(0.0f);
    step_ = 0;
}

void PinkNoiseModule::setParam(spec::ParamId, float) noexcept
{
}

void PinkNoiseModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;

    constexpr double kScale = 1.0 / static_cast<double>(kOctaves + 1);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        // Voss-McCartney: una fila distinta por muestra, en cadencia potencia de dos.
        ++step_;
        std::uint32_t branch = step_;
        int row = 0;
        while (row < kOctaves - 1 && (branch & 1u) == 0u)
        {
            branch >>= 1;
            ++row;
        }
        rows_[static_cast<std::size_t>(row)] = static_cast<float>(whiteFrom(seed_));

        double sum = whiteFrom(seed_);
        for (const float value : rows_) sum += static_cast<double>(value);
        outputs[0].data[0][i] = PortBus::sanitizeSample(static_cast<float>(sum * kScale));
    }
}

// --------------------------------------------------------------- LFSR burst ---

void LfsrBurstModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void LfsrBurstModule::reset() noexcept
{
    state_.fill(0u);
    count_.fill(0);
    prevTrigger_.fill(0.0f);
}

void LfsrBurstModule::setParam(spec::ParamId, float) noexcept
{
}

void LfsrBurstModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        std::uint32_t state = state_[voice];
        std::int32_t count = count_[voice];
        float previous = prevTrigger_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trigger = readInput(inputs, 0, voice, i);
            if (trigger > 0.0f && previous <= 0.0f)
            {
                state = 1u;
                count = kLfsrBurstSamples;
            }
            previous = trigger;

            float out = 0.0f;
            if (count > 0)
            {
                --count;
                if ((state & 1u) != 0u)
                {
                    state = (state >> 1) ^ kLfsrPolynomial;
                    out = 1.0f;
                }
                else
                {
                    state = state >> 1;
                    out = 0.0f;
                }
            }
            outputs[0].data[voice][i] = out;
        }
        state_[voice] = state;
        count_[voice] = count;
        prevTrigger_[voice] = previous;
    }
}

// --------------------------------------------------------------- Gate delay ---

void GateDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void GateDelayModule::reset() noexcept
{
    waitSamples_.fill(0);
    holdSamples_.fill(0);
    prevTrigger_.fill(0.0f);
}

void GateDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::gate_delay_delay)
        delayMs_ = std::clamp(value, 1.0f, 2000.0f);
    else if (param == spec::ParamId::gate_delay_length)
        lengthMs_ = std::clamp(value, 1.0f, 2000.0f);
}

void GateDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        std::int32_t wait = waitSamples_[voice];
        std::int32_t hold = holdSamples_[voice];
        float previous = prevTrigger_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trigger = readInput(inputs, 0, voice, i);
            if (trigger > 0.0f && previous <= 0.0f)
            {
                const double delayCv = static_cast<double>(readInput(inputs, 1, voice, i));
                const double seconds = static_cast<double>(delayMs_) / 1000.0 * std::exp2(delayCv * 4.0);
                wait = samplesFromSeconds(seconds, sampleRate_);
                hold = 0;
            }
            previous = trigger;

            if (wait > 0)
            {
                --wait;
                if (wait == 0)
                {
                    const double lengthCv = static_cast<double>(readInput(inputs, 2, voice, i));
                    const double seconds = static_cast<double>(lengthMs_) / 1000.0 * std::exp2(lengthCv * 4.0);
                    hold = samplesFromSeconds(seconds, sampleRate_);
                }
            }

            float out = 0.0f;
            if (hold > 0)
            {
                out = 1.0f;
                --hold;
            }
            outputs[0].data[voice][i] = out;
        }
        waitSamples_[voice] = wait;
        holdSamples_[voice] = hold;
        prevTrigger_[voice] = previous;
    }
}

// ----------------------------------------------------------- Sine harmonics ---

namespace {

// Suboctava, fundamental y parciales 2..6 mas el septimo puro (6.5x), como el
// objeto original: inc6 = inc5 + fundamental + suboctava.
constexpr int kPartialCount = 8;
constexpr double kPartialRatio[kPartialCount] = {0.5, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 6.5};
constexpr std::uint16_t kPartialPort[kPartialCount] = {2, 1, 3, 4, 5, 6, 7, 8};

} // namespace

void SineHarmonicsModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    level_.fill(0.0f);
    reset();
}

void SineHarmonicsModule::reset() noexcept
{
    for (auto& voice : phase_)
        voice.fill(0.0);
    prevSync_.fill(0.0f);
}

void SineHarmonicsModule::setParam(spec::ParamId param, float value) noexcept
{
    const float level = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::sine_harmonics_sub: level_[0] = level; break;
        case spec::ParamId::sine_harmonics_fund: level_[1] = level; break;
        case spec::ParamId::sine_harmonics_second: level_[2] = level; break;
        case spec::ParamId::sine_harmonics_third: level_[3] = level; break;
        case spec::ParamId::sine_harmonics_fourth: level_[4] = level; break;
        case spec::ParamId::sine_harmonics_fifth: level_[5] = level; break;
        case spec::ParamId::sine_harmonics_sixth: level_[6] = level; break;
        case spec::ParamId::sine_harmonics_seventh: level_[7] = level; break;
        default: break;
    }
}

void SineHarmonicsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 10);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto phases = phase_[voice];
        float prevSync = prevSync_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float syncIn = readInput(inputs, 9, voice, i);
            if (syncIn > 0.0f && prevSync <= 0.0f)
                phases.fill(0.0);
            prevSync = syncIn;

            const double note = 60.0 + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double base = frequencyFromNote(note, sampleRate_);

            double sum = 0.0;
            double total = 0.0;
            for (int partial = 0; partial < kPartialCount; ++partial)
            {
                const std::size_t index = static_cast<std::size_t>(partial);
                const double cv = static_cast<double>(readInput(inputs, kPartialPort[index], voice, i));
                const double level = std::clamp(static_cast<double>(level_[index]) + cv, 0.0, 1.0);
                sum += level * std::sin(kTwoPi * phases[index]);
                total += level;

                phases[index] += base * kPartialRatio[index];
                if (phases[index] >= 1.0) phases[index] -= std::floor(phases[index]);
            }

            const double normalised = sum / std::max(1.0, total);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(normalised));
        }
        phase_[voice] = phases;
        prevSync_[voice] = prevSync;
    }
}

} // namespace abd::axmod::dsp
