#include "Modules/Wave25Modules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

constexpr float kTwoPi = 6.283185307179586f;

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

void setStereoActive(PortBus* outputs) noexcept
{
    outputs[0].activeChannels = 2;
    outputs[1].activeChannels = 2;
}

// Coeficiente de caida exponencial para una constante de tiempo en segundos.
float decayCoefficient(float seconds, double sampleRate) noexcept
{
    const double sr = sampleRate > 1000.0 ? sampleRate : 48000.0;
    return static_cast<float>(std::exp(-1.0 / (std::max(0.001f, seconds) * sr)));
}

} // namespace

// ── clock_multiplier ─────────────────────────────────────────────────────

void ClockMultiplierModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void ClockMultiplierModule::reset() noexcept
{
    step_ = static_cast<float>(sampleRate_) * 0.25f;
    countdown_ = -1.0f;
    pulseLeft_ = 0.0f;
    counter_ = 0.0f;
    emitted_ = 0;
    prevClock_ = false;
    prevReset_ = false;
}

void ClockMultiplierModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::clock_multiplier_mult: mult_ = std::clamp(static_cast<int>(value + 0.5f), 1, 16); break;
        case spec::ParamId::clock_multiplier_swing: swing_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

float ClockMultiplierModule::delayUntilNextPulse() const noexcept
{
    // Los pulsos alternan largo/corto; con swing 0.5 ambos valen `step_`.
    const bool even = ((emitted_ - 1) % 2) == 0;
    const float factor = even ? swing_ : 1.0f - swing_;
    return std::max(1.0f, step_ * 2.0f * factor);
}

void ClockMultiplierModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 1, 1);

    const float sr = static_cast<float>(sampleRate_);
    const float pulseWidth = std::max(1.0f, sr * 0.001f);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        counter_ += 1.0f;
        const bool clockNow = isHigh(readInput(inputs, 0, 0, i));
        const bool resetNow = isHigh(readInput(inputs, 1, 0, i));

        if (resetNow && !prevReset_)
        {
            emitted_ = 0;
            countdown_ = -1.0f;
            pulseLeft_ = 0.0f;
            counter_ = 0.0f;
        }
        prevReset_ = resetNow;

        if (clockNow && !prevClock_)
        {
            // El primer reloj fija el periodo; sin referencia previa se asume 1 s.
            const float interval = counter_ > 2.0f ? counter_ : std::max(4.0f * step_, 4.0f);
            step_ = interval / static_cast<float>(mult_);
            pulseLeft_ = pulseWidth;
            emitted_ = 1;
            countdown_ = mult_ > 1 ? delayUntilNextPulse() : -1.0f;
            counter_ = 0.0f;
        }
        prevClock_ = clockNow;

        if (countdown_ > 0.0f)
        {
            countdown_ -= 1.0f;
            if (countdown_ <= 0.0f && emitted_ < mult_)
            {
                pulseLeft_ = pulseWidth;
                emitted_ += 1;
                countdown_ = emitted_ < mult_ ? delayUntilNextPulse() : -1.0f;
            }
        }

        if (pulseLeft_ > 0.0f)
        {
            pulseLeft_ -= 1.0f;
            outputs[0].data[0][i] = 1.0f;
        }
        else
        {
            outputs[0].data[0][i] = 0.0f;
        }
    }
}

// ── precision_adder ──────────────────────────────────────────────────────

void PrecisionAdderModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::precision_adder_gain_a: gainA_ = std::clamp(value, -2.0f, 2.0f); break;
        case spec::ParamId::precision_adder_gain_b: gainB_ = std::clamp(value, -2.0f, 2.0f); break;
        case spec::ParamId::precision_adder_gain_c: gainC_ = std::clamp(value, -2.0f, 2.0f); break;
        case spec::ParamId::precision_adder_offset: offset_ = std::clamp(value, -2.0f, 2.0f); break;
        default: break;
    }
}

void PrecisionAdderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 1, 1);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = readInput(inputs, 0, 0, i) * gainA_;
        const float b = readInput(inputs, 1, 0, i) * gainB_;
        const float c = readInput(inputs, 2, 0, i) * gainC_;
        outputs[0].data[0][i] = PortBus::sanitizeSample(a + b + c + offset_);
    }
}

// ── peak_hold ────────────────────────────────────────────────────────────

void PeakHoldModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void PeakHoldModule::reset() noexcept { peak_ = 0.0f; }

void PeakHoldModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::peak_hold_decay: decay_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::peak_hold_threshold: threshold_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void PeakHoldModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 1, 1);

    const float coefficient = decayCoefficient(0.002f + 3.0f * decay_, sampleRate_);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        if (isHigh(readInput(inputs, 1, 0, i)))
        {
            peak_ = 0.0f;
        }
        else
        {
            const float input = readInput(inputs, 0, 0, i);
            peak_ *= coefficient;
            if (input > peak_) peak_ = input;
            if (peak_ < threshold_) peak_ = 0.0f;
        }
        outputs[0].data[0][i] = PortBus::sanitizeSample(peak_);
    }
}

// ── stereo_width ─────────────────────────────────────────────────────────

void StereoWidthModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void StereoWidthModule::reset() noexcept { sideLow_ = 0.0f; }

void StereoWidthModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::stereo_width_width: width_ = std::clamp(value, 0.0f, 2.0f); break;
        case spec::ParamId::stereo_width_bass_mono: bassMono_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::stereo_width_level: level_ = std::clamp(value, 0.0f, 2.0f); break;
        default: break;
    }
}

void StereoWidthModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setStereoActive(outputs);

    const float sr = static_cast<float>(sampleRate_);
    const float bassCoefficient = std::clamp(1.0f - std::exp(-kTwoPi * 120.0f / sr), 0.0001f, 1.0f);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float left = readInput(inputs, 0, 0, i);
        const float right = readInput(inputs, 1, 0, i);
        const float mid = (left + right) * 0.5f;
        float side = (left - right) * 0.5f;

        // Los graves se pliegan al centro restando su componente lateral.
        sideLow_ += (side - sideLow_) * bassCoefficient;
        side -= sideLow_ * bassMono_;

        const float widthCv = readInput(inputs, 2, 0, i);
        side *= std::clamp(width_ + widthCv, 0.0f, 2.0f);

        outputs[0].data[0][i] = PortBus::sanitizeSample((mid + side) * level_);
        outputs[1].data[0][i] = PortBus::sanitizeSample((mid - side) * level_);
    }
}

// ── ping_pong_delay ──────────────────────────────────────────────────────

void PingPongDelayModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void PingPongDelayModule::reset() noexcept
{
    lineL_.fill(0.0f);
    lineR_.fill(0.0f);
    write_ = 0;
    dampL_ = 0.0f;
    dampR_ = 0.0f;
}

void PingPongDelayModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::ping_pong_delay_time: time_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::ping_pong_delay_feedback: feedback_ = std::clamp(value, 0.0f, 0.95f); break;
        case spec::ParamId::ping_pong_delay_mix: mix_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::ping_pong_delay_tone: tone_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

float PingPongDelayModule::readTap(const std::array<float, kMaxDelay>& line, float delaySamples) const noexcept
{
    float position = static_cast<float>(write_) - delaySamples;
    while (position < 0.0f) position += static_cast<float>(kMaxDelay);
    while (position >= static_cast<float>(kMaxDelay)) position -= static_cast<float>(kMaxDelay);

    const std::uint32_t index0 = static_cast<std::uint32_t>(position);
    const std::uint32_t index1 = (index0 + 1u) % kMaxDelay;
    const float fraction = position - static_cast<float>(index0);
    return line[index0] * (1.0f - fraction) + line[index1] * fraction;
}

void PingPongDelayModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setStereoActive(outputs);

    const float sr = static_cast<float>(sampleRate_);
    const float minDelay = std::max(2.0f, sr * 0.005f);
    const float maxDelay = static_cast<float>(kMaxDelay) - 3.0f;
    const float delaySamples = minDelay + (maxDelay - minDelay) * time_;
    const float feedback = std::min(0.95f, feedback_);
    const float dampCoefficient = 0.05f + 0.9f * tone_;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float dryL = readInput(inputs, 0, 0, i);
        const float dryR = readInput(inputs, 1, 0, i);
        const float tapL = readTap(lineL_, delaySamples);
        const float tapR = readTap(lineR_, delaySamples);

        // Realimentacion cruzada: la cola rebota de un canal al otro.
        dampL_ += (dryL + tapR * feedback - dampL_) * dampCoefficient;
        dampR_ += (dryR + tapL * feedback - dampR_) * dampCoefficient;

        lineL_[write_] = PortBus::sanitizeSample(dampL_);
        lineR_[write_] = PortBus::sanitizeSample(dampR_);
        write_ = (write_ + 1u) % kMaxDelay;

        outputs[0].data[0][i] = PortBus::sanitizeSample(dryL * (1.0f - mix_) + tapL * mix_);
        outputs[1].data[0][i] = PortBus::sanitizeSample(dryR * (1.0f - mix_) + tapR * mix_);
    }
}

// ── octave_switch ────────────────────────────────────────────────────────

void OctaveSwitchModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void OctaveSwitchModule::reset() noexcept
{
    current_ = 0.0f;
    primed_ = false;
}

void OctaveSwitchModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::octave_switch_up: up_ = std::clamp(static_cast<int>(value + 0.5f), 0, 3); break;
        case spec::ParamId::octave_switch_down: down_ = std::clamp(static_cast<int>(value + 0.5f), 0, 3); break;
        case spec::ParamId::octave_switch_smooth: smooth_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void OctaveSwitchModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 1, 1);

    const float offset = static_cast<float>(up_ - down_);
    const float coefficient = smooth_ <= 0.0f
        ? 0.0f
        : decayCoefficient(0.0005f + 0.25f * smooth_, sampleRate_);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        // El CV de desplazamiento se cuantiza a octavas enteras.
        const float shift = std::round(readInput(inputs, 1, 0, i));
        const float target = std::clamp(readInput(inputs, 0, 0, i) + offset + shift, -10.0f, 10.0f);

        if (!primed_)
        {
            current_ = target;
            primed_ = true;
        }
        else
        {
            current_ = target + (current_ - target) * coefficient;
        }
        outputs[0].data[0][i] = PortBus::sanitizeSample(current_);
    }
}

} // namespace abd::axmod::dsp
