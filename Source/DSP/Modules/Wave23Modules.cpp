#include "Modules/Wave23Modules.h"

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

// Ruido barato y determinista: xorshift32, sin estado global.
std::uint32_t nextRandom(std::uint32_t& state) noexcept
{
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return state;
}

float nextFloat(std::uint32_t& state) noexcept
{
    return static_cast<float>(nextRandom(state) >> 8) * (1.0f / 16777216.0f);
}

// Reparto de Bjorklund sobre un array fijo de 16 pasos, sin heap.
struct EuclidBuilder
{
    std::array<bool, 16>& out;
    std::array<int, 16> counts{};
    std::array<int, 16> remainders{};
    int pos{0};

    void emit(int level) noexcept
    {
        if (level == -1)
        {
            if (pos < 16) out[static_cast<std::size_t>(pos++)] = false;
            return;
        }
        if (level == -2)
        {
            if (pos < 16) out[static_cast<std::size_t>(pos++)] = true;
            return;
        }
        for (int i = 0; i < counts[static_cast<std::size_t>(level)]; ++i) emit(level - 1);
        if (remainders[static_cast<std::size_t>(level)] != 0) emit(level - 2);
    }
};

void buildEuclid(int steps, int pulses, std::array<bool, 16>& out) noexcept
{
    out.fill(false);
    steps = std::clamp(steps, 1, 16);
    if (pulses <= 0) return;
    if (pulses >= steps)
    {
        for (int i = 0; i < steps; ++i) out[static_cast<std::size_t>(i)] = true;
        return;
    }

    EuclidBuilder builder{out};
    int divisor = steps - pulses;
    builder.remainders[0] = pulses;
    int level = 0;
    while (true)
    {
        builder.counts[static_cast<std::size_t>(level)] = divisor / builder.remainders[static_cast<std::size_t>(level)];
        builder.remainders[static_cast<std::size_t>(level + 1)] =
            divisor % builder.remainders[static_cast<std::size_t>(level)];
        divisor = builder.remainders[static_cast<std::size_t>(level)];
        ++level;
        if (builder.remainders[static_cast<std::size_t>(level)] <= 1) break;
    }
    builder.counts[static_cast<std::size_t>(level)] = divisor;
    builder.emit(level);
}

double blockSeconds(const ProcessContext& ctx, std::uint32_t samples) noexcept
{
    const double rate = (ctx.sampleRate > 1000.0) ? ctx.sampleRate : 48000.0;
    return static_cast<double>(samples) / rate;
}

} // namespace

// ------------------------------------------------------------ Euclidean seq ---

void EuclideanSeqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void EuclideanSeqModule::reset() noexcept
{
    step_ = static_cast<std::uint32_t>(steps_) - 1u;
    prevClock_ = false;
    prevReset_ = false;
    prevHit_ = false;
    buildEuclid(steps_, pulses_, pattern_);
}

void EuclideanSeqModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::euclidean_seq_steps:
            steps_ = std::clamp(static_cast<int>(std::lround(value)), 1, 16);
            if (static_cast<int>(step_) >= steps_) step_ = 0;
            buildEuclid(steps_, pulses_, pattern_);
            break;
        case spec::ParamId::euclidean_seq_pulses:
            pulses_ = std::clamp(static_cast<int>(std::lround(value)), 0, 16);
            buildEuclid(steps_, pulses_, pattern_);
            break;
        case spec::ParamId::euclidean_seq_rotation:
            rotation_ = std::clamp(static_cast<int>(std::lround(value)), 0, 15);
            break;
        default:
            break;
    }
}

void EuclideanSeqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clockNow = isHigh(readInput(inputs, 0, 0, i));
        const bool resetNow = isHigh(readInput(inputs, 1, 0, i));

        if (resetNow && !prevReset_) step_ = static_cast<std::uint32_t>(steps_) - 1u;
        else if (clockNow && !prevClock_) step_ = (step_ + 1u) % static_cast<std::uint32_t>(steps_);

        const int index = (static_cast<int>(step_) + rotation_) % std::max(1, steps_);
        const bool hit = pattern_[static_cast<std::size_t>(index)];
        const bool accent = hit && !prevHit_;

        outputs[0].data[0][i] = hit ? 1.0f : 0.0f;
        outputs[1].data[0][i] = accent ? 1.0f : 0.0f;

        prevHit_ = hit;
        prevClock_ = clockNow;
        prevReset_ = resetNow;
    }
}

// ---------------------------------------------------------------- Turing seq ---

void TuringSeqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void TuringSeqModule::reset() noexcept
{
    reg_ = 0xACE1u;
    rng_ = 0x9E3779B9u;
    prevClock_ = false;
    cv_ = 0.0f;
    pulse_ = 0.0f;
}

void TuringSeqModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::turing_seq_prob: prob_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::turing_seq_length: length_ = std::clamp(static_cast<int>(std::lround(value)), 2, 16); break;
        case spec::ParamId::turing_seq_scale: scale_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3); break;
        case spec::ParamId::turing_seq_range: range_ = std::clamp(static_cast<int>(std::lround(value)), 1, 4); break;
        default: break;
    }
}

void TuringSeqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    static constexpr std::array<std::uint16_t, 4> kScaleMasks{0x0FFFu, 0x0AB5u, 0x05ADu, 0x0295u};

    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    const int bits = std::clamp(length_, 2, 16);
    const std::uint32_t mask = (1u << bits) - 1u;
    const float span = static_cast<float>(range_ * 12);
    reg_ &= mask;
    pulse_ = 0.0f;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clockNow = isHigh(readInput(inputs, 0, 0, i));
        if (clockNow && !prevClock_)
        {
            const std::uint32_t feedback = (reg_ >> (bits - 1)) & 1u;
            const float probability = std::clamp(prob_ + readInput(inputs, 1, 0, i), 0.0f, 1.0f);
            const std::uint32_t newBit = (nextFloat(rng_) < probability) ? (feedback ^ 1u) : feedback;
            reg_ = ((reg_ << 1) | newBit) & mask;

            const float fraction = static_cast<float>(reg_) / static_cast<float>((1u << bits) - 1u);
            int semis = static_cast<int>(std::lround(fraction * span));
            const std::uint16_t scaleMask = kScaleMasks[static_cast<std::size_t>(scale_)];
            const int note = ((semis % 12) + 12) % 12;
            for (int k = 0; k < 12; ++k)
            {
                const int candidate = (note + k) % 12;
                if ((scaleMask & (1u << candidate)) != 0u)
                {
                    semis += k;
                    break;
                }
            }
            cv_ = static_cast<float>(semis) / 12.0f;
            pulse_ = 1.0f;
        }

        outputs[0].data[0][i] = cv_;
        outputs[1].data[0][i] = pulse_;
        prevClock_ = clockNow;
    }
}

// -------------------------------------------------------------- Bernoulli gate ---

void BernoulliGateModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void BernoulliGateModule::reset() noexcept
{
    rng_ = 0x2545F491u;
    prevTrig_ = false;
    outA_ = 0.0f;
    outB_ = 0.0f;
}

void BernoulliGateModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::bernoulli_gate_prob) prob_ = std::clamp(value, 0.0f, 1.0f);
}

void BernoulliGateModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool trigNow = isHigh(readInput(inputs, 0, 0, i));
        if (trigNow && !prevTrig_)
        {
            const float probability = std::clamp(prob_ + readInput(inputs, 1, 0, i), 0.0f, 1.0f);
            const bool toA = nextFloat(rng_) < probability;
            outA_ = toA ? 1.0f : 0.0f;
            outB_ = toA ? 0.0f : 1.0f;
        }

        outputs[0].data[0][i] = outA_;
        outputs[1].data[0][i] = outB_;
        outA_ = 0.0f;
        outB_ = 0.0f;
        prevTrig_ = trigNow;
    }
}

// ------------------------------------------------------------------ Chaos LFO ---

void ChaosLfoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void ChaosLfoModule::reset() noexcept
{
    x_ = 0.1;
    y_ = 0.0;
    z_ = 0.0;
}

void ChaosLfoModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::chaos_lfo_rate: rate_ = std::clamp(value, 0.01f, 10.0f); break;
        case spec::ParamId::chaos_lfo_chaos: chaos_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::chaos_lfo_damp: damp_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void ChaosLfoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    (void)inputs;
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    for (std::uint16_t out = 0; out < 3; ++out) outputs[out].activeChannels = 1;

    const double sigma = 6.0 + static_cast<double>(chaos_) * 14.0;
    const double rho = 12.0 + static_cast<double>(chaos_) * 16.0;
    const double beta = 8.0 / 3.0;
    const double dt = static_cast<double>(rate_) * blockSeconds(ctx, n) * 4.0
                      * (1.0 - 0.8 * static_cast<double>(damp_));

    // Integración de Euler sobre el atractor de Lorenz, con topes de seguridad.
    x_ = std::clamp(x_ + dt * sigma * (y_ - x_), -200.0, 200.0);
    y_ = std::clamp(y_ + dt * (x_ * (rho - z_) - y_), -200.0, 200.0);
    z_ = std::clamp(z_ + dt * (x_ * y_ - beta * z_), 0.0, 300.0);

    const float outX = static_cast<float>(std::tanh(x_ * 0.1)) * 0.9f;
    const float outY = static_cast<float>(std::tanh(y_ * 0.1)) * 0.9f;
    const float outZ = static_cast<float>(std::tanh((z_ - 25.0) * 0.08)) * 0.9f;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[0].data[0][i] = outX;
        outputs[1].data[0][i] = outY;
        outputs[2].data[0][i] = outZ;
    }
}

// ------------------------------------------------------------ Matrix mixer 4x4 ---

void MatrixMixer4x4Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void MatrixMixer4x4Module::reset() noexcept
{
    gains_.fill(0.0f);
    for (int i = 0; i < 4; ++i) gains_[static_cast<std::size_t>(i * 4 + i)] = 1.0f;
}

void MatrixMixer4x4Module::setParam(spec::ParamId param, float value) noexcept
{
    int index = -1;
    switch (param)
    {
        case spec::ParamId::matrix_mixer_4x4_g11: index = 0; break;
        case spec::ParamId::matrix_mixer_4x4_g12: index = 1; break;
        case spec::ParamId::matrix_mixer_4x4_g13: index = 2; break;
        case spec::ParamId::matrix_mixer_4x4_g14: index = 3; break;
        case spec::ParamId::matrix_mixer_4x4_g21: index = 4; break;
        case spec::ParamId::matrix_mixer_4x4_g22: index = 5; break;
        case spec::ParamId::matrix_mixer_4x4_g23: index = 6; break;
        case spec::ParamId::matrix_mixer_4x4_g24: index = 7; break;
        case spec::ParamId::matrix_mixer_4x4_g31: index = 8; break;
        case spec::ParamId::matrix_mixer_4x4_g32: index = 9; break;
        case spec::ParamId::matrix_mixer_4x4_g33: index = 10; break;
        case spec::ParamId::matrix_mixer_4x4_g34: index = 11; break;
        case spec::ParamId::matrix_mixer_4x4_g41: index = 12; break;
        case spec::ParamId::matrix_mixer_4x4_g42: index = 13; break;
        case spec::ParamId::matrix_mixer_4x4_g43: index = 14; break;
        case spec::ParamId::matrix_mixer_4x4_g44: index = 15; break;
        default: break;
    }
    if (index >= 0) gains_[static_cast<std::size_t>(index)] = std::clamp(value, -1.0f, 1.0f);
}

void MatrixMixer4x4Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 4, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            for (std::uint32_t col = 0; col < 4; ++col)
            {
                float sum = 0.0f;
                for (std::uint32_t row = 0; row < 4; ++row)
                    sum += readInput(inputs, static_cast<std::uint16_t>(row), voice, i)
                           * gains_[static_cast<std::size_t>(row * 4 + col)];
                outputs[col].data[voice][i] = PortBus::sanitizeSample(sum);
            }
        }
    }
}

// ------------------------------------------------------------------ Quad VCA ---

void QuadVcaModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void QuadVcaModule::reset() noexcept { levels_.fill(0.8f); }

void QuadVcaModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::quad_vca_level_1: levels_[0] = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::quad_vca_level_2: levels_[1] = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::quad_vca_level_3: levels_[2] = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::quad_vca_level_4: levels_[3] = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::quad_vca_response: response_ = (value >= 0.5f) ? 1 : 0; break;
        default: break;
    }
}

void QuadVcaModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 8);
    setOutputChannels(outputs, 5, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            float mix = 0.0f;
            for (std::uint32_t ch = 0; ch < 4; ++ch)
            {
                const float cv = std::clamp(readInput(inputs, static_cast<std::uint16_t>(4 + ch), voice, i), 0.0f, 1.0f);
                const float shaped = (response_ == 1) ? (cv * cv) : cv;
                const float value = readInput(inputs, static_cast<std::uint16_t>(ch), voice, i)
                                    * levels_[ch] * shaped;
                outputs[ch].data[voice][i] = PortBus::sanitizeSample(value);
                mix += value;
            }
            outputs[4].data[voice][i] = PortBus::sanitizeSample(mix * 0.5f);
        }
    }
}

// ---------------------------------------------------------------- Sub octave ---

void SubOctaveModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void SubOctaveModule::reset() noexcept
{
    prevIn_.fill(0.0f);
    envelope_.fill(0.0f);
    sub1_.fill(false);
    sub2_.fill(false);
    flip_.fill(false);
}

void SubOctaveModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::sub_octave_blend) blend_ = std::clamp(value, 0.0f, 1.0f);
}

void SubOctaveModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 3, channels);
    const float releaseCoef = static_cast<float>(std::exp(-1.0 / (0.05 * sampleRate_)));

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float prev = prevIn_[voice];
        float env = envelope_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in = readInput(inputs, 0, voice, i);
            env = std::max(std::fabs(in), env * releaseCoef);
            if (prev < 0.0f && in >= 0.0f)
            {
                sub1_[voice] = !sub1_[voice];
                if (flip_[voice])
                {
                    sub2_[voice] = !sub2_[voice];
                    flip_[voice] = false;
                }
                else
                {
                    flip_[voice] = true;
                }
            }
            prev = in;

            const float amp = std::min(1.0f, env * 20.0f);
            const float s1 = (sub1_[voice] ? 1.0f : -1.0f) * amp;
            const float s2 = (sub2_[voice] ? 1.0f : -1.0f) * amp;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(s1);
            outputs[1].data[voice][i] = PortBus::sanitizeSample(s2);
            outputs[2].data[voice][i] = PortBus::sanitizeSample((1.0f - blend_) * in + blend_ * 0.5f * (s1 + s2));
        }
        prevIn_[voice] = prev;
        envelope_[voice] = env;
    }
}

// ------------------------------------------------------------- Karplus-Strong ---

void KarplusStringModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void KarplusStringModule::reset() noexcept
{
    for (auto& line : lines_) line.fill(0.0f);
    write_.fill(0);
    filtered_.fill(0.0f);
    prevNoise_.fill(0.0f);
    prevTrig_.fill(false);
    for (std::size_t voice = 0; voice < kMaxPolyVoices; ++voice)
        rng_[voice] = 0x1234567u + static_cast<std::uint32_t>(voice) * 0x9E3779B9u;
}

void KarplusStringModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::karplus_string_tune: tune_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::karplus_string_damping: damping_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::karplus_string_brightness: brightness_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::karplus_string_decay: decay_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void KarplusStringModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    const float feedback = 0.9f + 0.098f * decay_;
    const float dampCoef = damping_ * 0.7f;
    const float exciteCoef = 0.15f + 0.85f * brightness_;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float vOct = readInput(inputs, 0, voice, 0);
        const double note = 60.0 + static_cast<double>(tune_) + static_cast<double>(vOct) * 12.0;
        const double freq = 440.0 * std::exp2((note - 69.0) / 12.0);
        const float delaySamples = static_cast<float>(
            std::clamp(sampleRate_ / std::max(20.0, std::min(12000.0, freq)), 2.0, 4064.0));

        auto& line = lines_[voice];
        float filtered = filtered_[voice];
        float noisePrev = prevNoise_[voice];
        std::uint32_t write = write_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool trigNow = isHigh(readInput(inputs, 1, voice, i));
            if (trigNow && !prevTrig_[voice])
            {
                // Excitación: un soplo de ruido filtrado según el brillo.
                const std::uint32_t length = static_cast<std::uint32_t>(delaySamples);
                for (std::uint32_t k = 0; k < length; ++k)
                {
                    const float noise = nextFloat(rng_[voice]) * 2.0f - 1.0f;
                    const float shaped = exciteCoef * noise + (1.0f - exciteCoef) * noisePrev;
                    noisePrev = shaped;
                    line[static_cast<std::size_t>(k)] = shaped * 0.5f;
                }
                write = length;
                filtered = 0.0f;
            }
            prevTrig_[voice] = trigNow;

            float readPos = static_cast<float>(write) - delaySamples;
            if (readPos < 0.0f) readPos += static_cast<float>(kMaxDelay);
            const std::uint32_t index0 = static_cast<std::uint32_t>(readPos) % kMaxDelay;
            const std::uint32_t index1 = (index0 + 1u) % kMaxDelay;
            const float frac = readPos - static_cast<float>(static_cast<std::uint32_t>(readPos));
            const float delayed = line[index0] * (1.0f - frac) + line[index1] * frac;

            filtered = delayed * (1.0f - dampCoef) + filtered * dampCoef;
            line[write] = PortBus::sanitizeSample(filtered * feedback);
            write = (write + 1u) % kMaxDelay;

            outputs[0].data[voice][i] = PortBus::sanitizeSample(delayed * 0.9f);
        }

        filtered_[voice] = filtered;
        prevNoise_[voice] = noisePrev;
        write_[voice] = write;
    }
}

} // namespace abd::axmod::dsp
