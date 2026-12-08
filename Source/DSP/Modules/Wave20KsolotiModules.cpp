#include "Modules/Wave20KsolotiModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

inline constexpr double kPi = 3.14159265358979323846;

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

// Coeficiente de una rama exponencial para un tiempo en segundos.
double timeCoef(double seconds, double sampleRate) noexcept
{
    const double tau = std::max(0.0005, seconds);
    return 1.0 - std::exp(-1.0 / (tau * sampleRate));
}

} // namespace

// ------------------------------------------------------------------ AND gate ---

void GateAndModule::prepare(double, std::uint32_t) noexcept { reset(); }
void GateAndModule::reset() noexcept {}
void GateAndModule::setParam(spec::ParamId, float) noexcept {}

void GateAndModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool both = isHigh(readInput(inputs, 0, voice, i)) && isHigh(readInput(inputs, 1, voice, i));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(both ? 1.0f : 0.0f);
        }
    }
}

// ------------------------------------------------------------------ XOR gate ---

void GateXorModule::prepare(double, std::uint32_t) noexcept { reset(); }
void GateXorModule::reset() noexcept {}
void GateXorModule::setParam(spec::ParamId, float) noexcept {}

void GateXorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool only = isHigh(readInput(inputs, 0, voice, i)) != isHigh(readInput(inputs, 1, voice, i));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(only ? 1.0f : 0.0f);
        }
    }
}

// ------------------------------------------------------------ Toggle flip-flop ---

void ToggleFfModule::prepare(double, std::uint32_t) noexcept { reset(); }

void ToggleFfModule::reset() noexcept
{
    state_.fill(0.0f);
    prevTrig_.fill(0.0f);
}

void ToggleFfModule::setParam(spec::ParamId, float) noexcept {}

void ToggleFfModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float state = state_[voice];
        float prevTrig = prevTrig_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trig = readInput(inputs, 0, voice, i);
            // RESET y SET mandan sobre el pulso de Toggle, en ese orden.
            if (isHigh(readInput(inputs, 2, voice, i))) state = 0.0f;
            else if (isHigh(readInput(inputs, 1, voice, i))) state = 1.0f;
            else if (isHigh(trig) && !isHigh(prevTrig)) state = 1.0f - state;
            prevTrig = trig;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(state);
        }
        state_[voice] = state;
        prevTrig_[voice] = prevTrig;
    }
}

// -------------------------------------------------------------------- Impulse ---

void ImpulseModule::prepare(double, std::uint32_t) noexcept { reset(); }
void ImpulseModule::reset() noexcept { prevTrig_.fill(0.0f); }
void ImpulseModule::setParam(spec::ParamId, float) noexcept {}

void ImpulseModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float prevTrig = prevTrig_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trig = readInput(inputs, 0, voice, i);
            const bool pulse = isHigh(trig) && !isHigh(prevTrig);
            prevTrig = trig;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(pulse ? 1.0f : 0.0f);
        }
        prevTrig_[voice] = prevTrig;
    }
}

// ----------------------------------------------------------------- AD envelope ---

void EnvAdModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void EnvAdModule::reset() noexcept
{
    value_.fill(0.0f);
    prevTrig_.fill(0.0f);
    attacking_.fill(false);
}

void EnvAdModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::env_ad_attack: attack_ = std::clamp(value, 0.001f, 10.0f); break;
        case spec::ParamId::env_ad_decay: decay_ = std::clamp(value, 0.001f, 10.0f); break;
        default: break;
    }
}

void EnvAdModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    // La subida es lineal; la caida, exponencial, como el objeto original.
    const float attackStep = static_cast<float>(1.0 / (std::max(0.001f, attack_) * sampleRate_));
    const float decayCoef = static_cast<float>(timeCoef(decay_, sampleRate_));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float value = value_[voice];
        float prevTrig = prevTrig_[voice];
        bool attacking = attacking_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trig = readInput(inputs, 0, voice, i);
            if (isHigh(trig) && !isHigh(prevTrig)) attacking = true;
            prevTrig = trig;

            if (attacking)
            {
                value += attackStep;
                if (value >= 1.0f)
                {
                    value = 1.0f;
                    attacking = false;
                }
            }
            else
            {
                value += (0.0f - value) * decayCoef;
                if (value < 0.0005f) value = 0.0f;
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(value);
        }

        value_[voice] = value;
        prevTrig_[voice] = prevTrig;
        attacking_[voice] = attacking;
    }
}

// ------------------------------------------------------- Two-stage function gen ---

void EnvLine2Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void EnvLine2Module::reset() noexcept
{
    stage_.fill(Stage::idle);
    value_.fill(0.0f);
    progress_.fill(0.0f);
    prevTrig_.fill(0.0f);
}

void EnvLine2Module::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::env_line2_level0: level0_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::env_line2_level1: level1_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::env_line2_level2: level2_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::env_line2_time_a: timeA_ = std::clamp(value, 0.001f, 5.0f); break;
        case spec::ParamId::env_line2_time_b: timeB_ = std::clamp(value, 0.001f, 5.0f); break;
        default: break;
    }
}

void EnvLine2Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;
    outputs[1].activeChannels = channels;

    const float stepA = static_cast<float>(1.0 / (std::max(0.001f, timeA_) * sampleRate_));
    const float stepB = static_cast<float>(1.0 / (std::max(0.001f, timeB_) * sampleRate_));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        Stage stage = stage_[voice];
        float value = value_[voice];
        float progress = progress_[voice];
        float prevTrig = prevTrig_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trig = readInput(inputs, 0, voice, i);
            if (isHigh(trig) && !isHigh(prevTrig))
            {
                stage = Stage::segmentA;
                progress = 0.0f;
                value = level0_;
            }
            prevTrig = trig;

            switch (stage)
            {
                case Stage::segmentA:
                    progress += stepA;
                    if (progress >= 1.0f)
                    {
                        progress = 0.0f;
                        value = level1_;
                        stage = Stage::segmentB;
                    }
                    else
                    {
                        value = level0_ + (level1_ - level0_) * progress;
                    }
                    break;
                case Stage::segmentB:
                    progress += stepB;
                    if (progress >= 1.0f)
                    {
                        progress = 1.0f;
                        value = level2_;
                        stage = Stage::hold;
                    }
                    else
                    {
                        value = level1_ + (level2_ - level1_) * progress;
                    }
                    break;
                case Stage::hold:
                case Stage::idle:
                default:
                    value = level2_;
                    break;
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(value);
            // La fase recorre los dos tramos y se queda arriba al terminar.
            const float phase = (stage == Stage::segmentA) ? progress * 0.5f
                              : (stage == Stage::segmentB) ? 0.5f + progress * 0.5f
                                                           : 1.0f;
            outputs[1].data[voice][i] = PortBus::sanitizeSample(phase);
        }

        stage_[voice] = stage;
        value_[voice] = value;
        progress_[voice] = progress;
        prevTrig_[voice] = prevTrig;
    }
}

// ---------------------------------------------------------------- Super square ---

void SuperSquareModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SuperSquareModule::reset() noexcept
{
    for (auto& voice : phase_) voice.fill(0.0);
}

void SuperSquareModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::supersquare_pitch)
        semitones_ = std::clamp(value, -24.0f, 24.0f);
}

void SuperSquareModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    outputs[0].activeChannels = channels;

    // Siete cuadradas repartidas en una franja estrecha de desafinacion.
    constexpr double kDetune[7] = {-0.12, -0.08, -0.04, 0.0, 0.04, 0.08, 0.12};

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(semitones_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            double sum = 0.0;
            for (std::uint32_t osc = 0; osc < 7; ++osc)
            {
                const double increment = std::clamp(hzFromNote(note + kDetune[osc]) / sampleRate_, 0.0, 0.45);
                sum += bandLimitedSquare(phase_[voice][osc], increment);
                double next = phase_[voice][osc] + increment;
                if (next >= 1.0) next -= std::floor(next);
                phase_[voice][osc] = next;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(sum / 7.0));
        }
    }
}

// ----------------------------------------------------------------- Downsampler ---

void BitcrusherModule::prepare(double, std::uint32_t) noexcept { reset(); }

void BitcrusherModule::reset() noexcept
{
    held_.fill(0.0f);
    phase_.fill(1.0f); // primera muestra siempre se captura
}

void BitcrusherModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::bitcrusher_rate) rate_ = std::clamp(value, 0.02f, 1.0f);
    else if (param == spec::ParamId::bitcrusher_bits) bits_ = std::clamp(static_cast<int>(std::lround(value)), 1, 24);
}

void BitcrusherModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float held = held_[voice]; float phase = phase_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float rateCv = readInput(inputs, 2, voice, i); const float rate = std::clamp(rate_ + rateCv * 0.5f, 0.02f, 1.0f);
            const bool capture = phase >= 1.0f; if (capture) phase -= 1.0f;
            phase += rate * 0.125f; if (phase > 1.0e6f) phase = std::fmod(phase, 1.0f); // rate=1 conserva hold cada 8; rate<1 ralentiza; 0 allocs
            if (capture) held = 0.5f * (readInput(inputs, 0, voice, i) + readInput(inputs, 1, voice, i));
            float out = held;
            if (bits_ < 24)
            {
                const float levels = static_cast<float>(1u << bits_); const float step = 2.0f / (levels - 1.0f); // N=2^bits niveles uniformes
                const float clamped = std::clamp(out, -1.0f, 1.0f); const float last = levels - 1.0f;
                const float quantized = std::floor((clamped + 1.0f) / step + 0.5f);
                out = -1.0f + std::clamp(quantized, 0.0f, last) * step;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(out);
        }
        held_[voice] = held; phase_[voice] = phase;
    }
}

// ---------------------------------------------------------------------- Mux 8 ---

void Mux8Module::prepare(double, std::uint32_t) noexcept { reset(); }
void Mux8Module::reset() noexcept {}
void Mux8Module::setParam(spec::ParamId, float) noexcept {}

void Mux8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 9);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            // SELECT en voltaje normalizado: 0..1 reparte las ocho entradas.
            const float select = std::clamp(readInput(inputs, 8, voice, i), 0.0f, 1.0f);
            const std::uint32_t index = std::min<std::uint32_t>(7u, static_cast<std::uint32_t>(select * 8.0f));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(readInput(inputs, static_cast<std::uint16_t>(index), voice, i));
        }
    }
}

// -------------------------------------------------------------- Stereo lowpass ---

void StereoLpModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void StereoLpModule::reset() noexcept
{
    for (auto& voice : state_)
        for (auto& channel : voice) channel.fill(0.0f);
}

void StereoLpModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::stereo_lp_cutoff: cutoff_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::stereo_lp_resonance: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::stereo_lp_fx2: oversample_ = (value >= 0.5f) ? 1.0f : 0.0f; break;
        default: break;
    }
}

void StereoLpModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    outputs[1].activeChannels = channels;

    const double rate = sampleRate_ * (oversample_ > 0.5f ? 2.0 : 1.0);
    const double hz = std::clamp(1000.0 * std::exp2(static_cast<double>(cutoff_) / 12.0), 20.0, rate * 0.4);
    const double g = std::tan(kPi * hz / rate);
    const double k = 1.0 / (0.5 + static_cast<double>(resonance_) * 11.5);
    const float a1 = static_cast<float>(1.0 / (1.0 + g * (g + k)));
    const float a2 = static_cast<float>(g * static_cast<double>(a1));
    const float a3 = static_cast<float>(g * static_cast<double>(a2));
    const int passes = (oversample_ > 0.5f) ? 2 : 1;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t sample = 0; sample < n; ++sample)
        {
            for (std::uint32_t ch = 0; ch < 2; ++ch)
            {
                float ic1 = state_[voice][ch][0];
                float ic2 = state_[voice][ch][1];
                float out = 0.0f;
                const float in = readInput(inputs, static_cast<std::uint16_t>(ch), voice, sample);
                for (int pass = 0; pass < passes; ++pass)
                {
                    const float v3 = in - ic2;
                    const float v1 = a1 * ic1 + a2 * v3;
                    const float v2 = ic2 + a2 * ic1 + a3 * v3;
                    ic1 = 2.0f * v1 - ic1;
                    ic2 = 2.0f * v2 - ic2;
                    out = v2;
                }
                state_[voice][ch][0] = ic1;
                state_[voice][ch][1] = ic2;
                outputs[ch].data[voice][sample] = PortBus::sanitizeSample(out);
            }
        }
    }
}

} // namespace abd::axmod::dsp
