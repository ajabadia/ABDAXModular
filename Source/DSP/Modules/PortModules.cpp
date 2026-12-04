#include "Modules/PortModules.h"
#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
inline double polyBlep(double phase, double increment) noexcept
{
    if (increment <= 0.0) return 0.0;
    if (phase < increment)
    {
        const double t = phase / increment;
        return t + t - t * t - 1.0;
    }
    if (phase > 1.0 - increment)
    {
        const double t = (phase - 1.0) / increment;
        return t * t + t + t + 1.0;
    }
    return 0.0;
}

inline float attenuationGain(int index) noexcept
{
    static constexpr float kGains[8] = {
        0.1258925f, 0.0630957f, 0.0316228f, 0.0158489f,
        0.0079433f, 1.0f, 0.5011872f, 0.2511886f,
    };
    return kGains[std::clamp(index, 0, 7)];
}
} // namespace

void BrdsSawModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void BrdsSawModule::reset() noexcept
{
    phase_.fill(0.0);
}

void BrdsSawModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::brds_saw_pitch)
        pitchSemitones_ = std::clamp(value, -24.0f, 24.0f);
}

void BrdsSawModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        double phase = phase_[channel];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float vOct = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            const double note = 60.0 + static_cast<double>(pitchSemitones_) + static_cast<double>(vOct) * 12.0;
            const double hz = 440.0 * std::exp2((note - 69.0) / 12.0);
            const double increment = std::clamp(hz / sampleRate_, 0.0, 0.45);

            const double raw = phase * 2.0 - 1.0;
            const double saw = raw - polyBlep(phase, increment);
            outputs[0].data[channel][i] = PortBus::sanitizeSample(static_cast<float>(saw));

            phase += increment;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[channel] = phase;
    }
}

void ConvolutionModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    rebuildImpulse();
    reset();
}

void ConvolutionModule::reset() noexcept
{
    for (auto& voice : history_) voice.fill(0.0f);
    writeIndex_.fill(0);
    lastChannels_ = 1;
}

void ConvolutionModule::rebuildImpulse() noexcept
{
    const int length = std::clamp(length_, 16, static_cast<int>(kMaxIrLength));
    std::uint32_t state = 0x9e3779b9u;
    double sumAbs = 0.0;
    for (int i = 0; i < length; ++i)
    {
        state = state * 1664525u + 1013904223u;
        const float noise = static_cast<float>(state) / 2147483648.0f - 1.0f;
        const float shaping = 2.0f + decay_ * 8.0f;
        const float envelope = std::exp(-shaping * static_cast<float>(i) / static_cast<float>(std::max(1, length - 1)));
        const float tap = noise * envelope;
        impulse_[static_cast<std::size_t>(i)] = tap;
        sumAbs += std::abs(static_cast<double>(tap));
    }
    const float scale = (sumAbs > 1.0e-9) ? static_cast<float>(0.98 / sumAbs) : 0.0f;
    for (int i = 0; i < length; ++i)
        impulse_[static_cast<std::size_t>(i)] *= scale;
}

void ConvolutionModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::convolution_length:
            length_ = std::clamp(static_cast<int>(std::lround(value)), 16, static_cast<int>(kMaxIrLength));
            rebuildImpulse();
            break;
        case spec::ParamId::convolution_decay:
            decay_ = std::clamp(value, 0.05f, 0.99f);
            rebuildImpulse();
            break;
        case spec::ParamId::convolution_attenuation:
            attenuationGain_ = attenuationGain(static_cast<int>(std::lround(value)));
            break;
        default:
            break;
    }
}

void ConvolutionModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    if (channels < lastChannels_)
    {
        for (std::uint32_t v = channels; v < lastChannels_; ++v)
        {
            history_[v].fill(0.0f);
            writeIndex_[v] = 0;
        }
    }
    lastChannels_ = channels;

    const int length = std::clamp(length_, 16, static_cast<int>(kMaxIrLength));
    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        auto& history = history_[channel];
        std::uint32_t write = writeIndex_[channel];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float input = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            history[write] = input;

            std::uint32_t read = write;
            float sum = 0.0f;
            for (int tap = 0; tap < length; ++tap)
            {
                sum += impulse_[static_cast<std::size_t>(tap)] * history[read];
                read = (read == 0) ? static_cast<std::uint32_t>(kMaxIrLength - 1) : read - 1;
            }
            outputs[0].data[channel][i] = PortBus::sanitizeSample(sum * attenuationGain_);

            write += 1;
            if (write >= kMaxIrLength) write = 0;
        }
        writeIndex_[channel] = write;
    }
}

} // namespace abd::axmod::dsp
