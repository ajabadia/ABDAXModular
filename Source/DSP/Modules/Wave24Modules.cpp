#include "Modules/Wave24Modules.h"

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

// Ruido determinista por voz: xorshift32, sin estado global ni heap.
std::uint32_t nextRandom(std::uint32_t& state) noexcept
{
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return state;
}

float nextBipolar(std::uint32_t& state) noexcept
{
    return static_cast<float>(nextRandom(state) >> 8) * (1.0f / 16777216.0f) * 2.0f - 1.0f;
}

// Frecuencia de una nota MIDI (float) limitada a un rango audible seguro.
float noteToHz(float note, float low, float high) noexcept
{
    const float hz = 440.0f * std::exp2((note - 69.0f) / 12.0f);
    return std::clamp(hz, low, high);
}

float decayCoefficient(float seconds, double sampleRate) noexcept
{
    const double sr = sampleRate > 1000.0 ? sampleRate : 48000.0;
    return static_cast<float>(std::exp(-1.0 / (std::max(0.001f, seconds) * sr)));
}

float morphWave(float phase, float shape) noexcept
{
    const float sine = std::sin(kTwoPi * phase);
    const float tri = 1.0f - 4.0f * std::abs(phase - 0.5f);
    const float saw = 2.0f * phase - 1.0f;
    const float pulse = phase < 0.5f ? 1.0f : -1.0f;

    const float position = std::clamp(shape, 0.0f, 1.0f) * 3.0f;
    const int index = std::min(2, static_cast<int>(position));
    const float frac = position - static_cast<float>(index);
    const float from = index == 0 ? sine : (index == 1 ? tri : saw);
    const float to = index == 0 ? tri : (index == 1 ? saw : pulse);
    return from + (to - from) * frac;
}

} // namespace

// ── const_cv ─────────────────────────────────────────────────────────────

void ConstCvModule::prepare(double, std::uint32_t) noexcept { reset(); }

void ConstCvModule::reset() noexcept { value_ = 0.0f; mode_ = 0; }

void ConstCvModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::const_cv_value: value_ = std::clamp(value, -1.0f, 1.0f); break;
        case spec::ParamId::const_cv_mode: mode_ = value >= 0.5f ? 1 : 0; break;
        default: break;
    }
}

void ConstCvModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 1, 1);
    const float out = mode_ == 0 ? value_ : (value_ + 1.0f) * 0.5f;
    for (std::uint32_t i = 0; i < n; ++i) outputs[0].data[0][i] = out;
}

// ── drum_synth ───────────────────────────────────────────────────────────

void DrumSynthModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void DrumSynthModule::reset() noexcept
{
    memPhase_.fill(0.0f);
    memEnv_.fill(0.0f);
    noiseEnv_.fill(0.0f);
    pitchEnv_.fill(0.0f);
    noiseHp_.fill(0.0f);
    noisePrev_.fill(0.0f);
    prevTrig_.fill(false);
    for (std::size_t voice = 0; voice < kMaxPolyVoices; ++voice)
        rng_[voice] = 0x1F123BB5u + static_cast<std::uint32_t>(voice) * 0x9E3779B9u;
}

void DrumSynthModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::drum_synth_m_tune: mTune_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::drum_synth_s_tune: sTune_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::drum_synth_m_decay: mDecay_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::drum_synth_s_decay: sDecay_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::drum_synth_mix: mix_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void DrumSynthModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    const float memCoef = decayCoefficient(0.04f + 0.85f * mDecay_, sampleRate_);
    const float noiseCoef = decayCoefficient(0.02f + 0.5f * sDecay_, sampleRate_);
    const float pitchCoef = decayCoefficient(0.05f, sampleRate_);
    const float noiseTone = std::clamp(0.45f + sTune_ / 60.0f, 0.1f, 0.95f);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float pitchCv = readInput(inputs, 2, voice, 0);
        float phase = memPhase_[voice];
        float memEnv = memEnv_[voice];
        float noiseEnv = noiseEnv_[voice];
        float pitchEnv = pitchEnv_[voice];
        float highpass = noiseHp_[voice];
        float previous = noisePrev_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool trigNow = isHigh(readInput(inputs, 0, voice, i));
            if (trigNow && !prevTrig_[voice])
            {
                const float vel = readInput(inputs, 1, voice, i);
                const float level = vel > 0.01f ? std::clamp(vel, 0.0f, 1.0f) : 1.0f;
                phase = 0.0f;
                memEnv = level;
                noiseEnv = level;
                pitchEnv = 1.0f;
            }
            prevTrig_[voice] = trigNow;

            // Membrana: seno con caída de tono rápida al golpear.
            const float note = 36.0f + mTune_ + pitchCv * 12.0f + 24.0f * pitchEnv;
            const float body = std::sin(kTwoPi * phase) * memEnv;
            phase += noteToHz(note, 25.0f, 2000.0f) / static_cast<float>(sampleRate_);
            if (phase >= 1.0f) phase -= 1.0f;

            // Ruido de caja: blanco pasado por un pasa-altos de un polo.
            const float white = nextBipolar(rng_[voice]);
            highpass = white - previous + noiseTone * highpass;
            previous = white;
            const float snare = highpass * noiseEnv * 0.6f;

            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                ((1.0f - mix_) * body + mix_ * snare) * 0.9f);

            memEnv *= memCoef;
            noiseEnv *= noiseCoef;
            pitchEnv *= pitchCoef;
        }

        memPhase_[voice] = phase;
        memEnv_[voice] = memEnv;
        noiseEnv_[voice] = noiseEnv;
        pitchEnv_[voice] = pitchEnv;
        noiseHp_[voice] = highpass;
        noisePrev_[voice] = previous;
    }
}

// ── braids_macro ─────────────────────────────────────────────────────────

void BraidsMacroModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BraidsMacroModule::reset() noexcept
{
    phase_.fill(0.0f);
    fmPhase_.fill(0.0f);
    tilt_.fill(0.0f);
}

void BraidsMacroModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::braids_macro_pitch: pitch_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::braids_macro_timbre: timbre_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::braids_macro_color: color_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::braids_macro_shape: shape_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void BraidsMacroModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    const float sr = static_cast<float>(sampleRate_ > 1000.0 ? sampleRate_ : 48000.0);
    const float tiltCoef = std::clamp(1.0f - (2500.0f / sr) * kTwoPi, 0.0f, 0.995f);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float vOct = readInput(inputs, 0, voice, 0);
        const float timbreCv = readInput(inputs, 1, voice, 0);
        const float colorCv = readInput(inputs, 2, voice, 0);
        const float timbre = std::clamp(timbre_ + timbreCv, 0.0f, 1.0f);
        const float color = std::clamp(color_ + colorCv, 0.0f, 1.0f);

        const float note = 60.0f + pitch_ + vOct * 12.0f;
        const float hz = noteToHz(note, 8.0f, sr * 0.45f);
        const float increment = hz / sr;

        float phase = phase_[voice];
        float fmPhase = fmPhase_[voice];
        float tilt = tilt_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float modulation = std::sin(kTwoPi * fmPhase) * timbre * 0.75f;
            float warped = phase + modulation * 0.5f;
            warped -= std::floor(warped);

            const float shaped = morphWave(warped, shape_);
            tilt = shaped * (1.0f - tiltCoef) + tilt * tiltCoef;
            const float mixed = tilt + (shaped - tilt) * color;

            outputs[0].data[voice][i] = PortBus::sanitizeSample(mixed * 0.8f);

            phase += increment;
            if (phase >= 1.0f) phase -= 1.0f;
            fmPhase += increment * 2.0f;
            if (fmPhase >= 1.0f) fmPhase -= 1.0f;
        }

        phase_[voice] = phase;
        fmPhase_[voice] = fmPhase;
        tilt_[voice] = tilt;
    }
}

// ── multiladder ──────────────────────────────────────────────────────────

void MultiladderModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MultiladderModule::reset() noexcept
{
    for (auto& voice : stages_) voice.fill(0.0f);
    feedback_.fill(0.0f);
}

void MultiladderModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::multiladder_cutoff: cutoff_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::multiladder_spread: spread_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::multiladder_resonance: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void MultiladderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    const float sr = static_cast<float>(sampleRate_ > 1000.0 ? sampleRate_ : 48000.0);
    const float cutoffCv = readInput(inputs, 1, 0, 0);
    const float spreadCv = readInput(inputs, 2, 0, 0);
    const float resCv = readInput(inputs, 3, 0, 0);

    const float cut = std::clamp(cutoff_ + cutoffCv * 0.5f, 0.0f, 1.0f);
    const float spread = std::clamp(spread_ + spreadCv, 0.0f, 1.0f);
    const float res = std::clamp(resonance_ + resCv, 0.0f, 0.96f);

    float g[4] = {0.0f, 0.0f, 0.0f, 0.0f};
    for (int stage = 0; stage < 4; ++stage)
    {
        const float base = 40.0f * std::pow(400.0f, cut);
        const float hz = std::clamp(base * (1.0f + spread * 1.6f * static_cast<float>(stage)), 20.0f, sr * 0.45f);
        g[stage] = std::tan(3.14159265f * hz / sr);
    }

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        auto& stages = stages_[voice];
        float fb = feedback_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float input = readInput(inputs, 0, voice, i) - res * fb;
            float signal = input;
            for (int stage = 0; stage < 4; ++stage)
            {
                const float y = (g[stage] * signal + stages[static_cast<std::size_t>(stage)]) / (1.0f + g[stage]);
                stages[static_cast<std::size_t>(stage)] = 2.0f * y - stages[static_cast<std::size_t>(stage)];
                signal = y;
            }
            fb = std::tanh(signal);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(signal);
        }
        feedback_[voice] = fb;
    }
}

// ── physical_bar ─────────────────────────────────────────────────────────

void PhysicalBarModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void PhysicalBarModule::reset() noexcept
{
    for (auto& voice : phase_) voice.fill(0.0f);
    for (auto& voice : amp_) voice.fill(0.0f);
    prevTrig_.fill(false);
    for (std::size_t voice = 0; voice < kMaxPolyVoices; ++voice)
        rng_[voice] = 0x2545F491u + static_cast<std::uint32_t>(voice) * 0x85EBCA6Bu;
}

void PhysicalBarModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::physical_bar_tune: tune_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::physical_bar_damping: damping_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::physical_bar_decay: decay_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::physical_bar_material: material_ = std::clamp(static_cast<int>(value + 0.5f), 0, 3); break;
        default: break;
    }
}

void PhysicalBarModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    static constexpr float kRatios[4][kModes] = {
        {1.0f, 2.76f, 5.40f, 8.93f},
        {1.0f, 3.90f, 8.20f, 13.30f},
        {1.0f, 2.30f, 4.50f, 7.10f},
        {1.0f, 4.20f, 9.60f, 16.10f},
    };
    const float sr = static_cast<float>(sampleRate_ > 1000.0 ? sampleRate_ : 48000.0);
    const float materialIndex = static_cast<float>(material_);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float vOct = readInput(inputs, 1, voice, 0);
        const float dampCv = readInput(inputs, 2, voice, 0);
        const float damping = std::clamp(damping_ + dampCv, 0.0f, 1.0f);
        const float note = 60.0f + tune_ + vOct * 12.0f;
        const float baseHz = noteToHz(note, 40.0f, 4000.0f);

        float coefficients[kModes] = {0.0f, 0.0f, 0.0f, 0.0f};
        for (std::size_t mode = 0; mode < kModes; ++mode)
        {
            const std::size_t row = static_cast<std::size_t>(std::min(3.0f, materialIndex));
            const float tau = (0.06f + 2.4f * decay_) / (1.0f + damping * 4.0f) / (1.0f + kRatios[row][mode] * 0.25f);
            coefficients[mode] = decayCoefficient(tau, sampleRate_);
        }

        auto& phases = phase_[voice];
        auto& amps = amp_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool trigNow = isHigh(readInput(inputs, 0, voice, i));
            if (trigNow && !prevTrig_[voice])
            {
                const std::size_t row = static_cast<std::size_t>(std::min(3.0f, materialIndex));
                for (std::size_t mode = 0; mode < kModes; ++mode)
                {
                    phases[mode] = 0.0f;
                    const float sign = nextBipolar(rng_[voice]) < 0.0f ? -1.0f : 1.0f;
                    amps[mode] = sign * 0.9f / (1.0f + kRatios[row][mode]);
                }
            }
            prevTrig_[voice] = trigNow;

            const std::size_t row = static_cast<std::size_t>(std::min(3.0f, materialIndex));
            float sum = 0.0f;
            for (std::size_t mode = 0; mode < kModes; ++mode)
            {
                sum += std::sin(kTwoPi * phases[mode]) * amps[mode];
                phases[mode] += baseHz * kRatios[row][mode] / sr;
                if (phases[mode] >= 1.0f) phases[mode] -= 1.0f;
                amps[mode] *= coefficients[mode];
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(sum * 0.7f);
        }
    }
}

// ── ana_kick ─────────────────────────────────────────────────────────────

void AnaKickModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void AnaKickModule::reset() noexcept
{
    phase_.fill(0.0f);
    amp_.fill(0.0f);
    pitchEnv_.fill(0.0f);
    prevTrig_.fill(false);
}

void AnaKickModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::ana_kick_tune: tune_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::ana_kick_decay: decay_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::ana_kick_punch: punch_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::ana_kick_drive: drive_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::ana_kick_sat: sat_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void AnaKickModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    const float sr = static_cast<float>(sampleRate_ > 1000.0 ? sampleRate_ : 48000.0);
    const float ampCoef = decayCoefficient(0.06f + 1.1f * decay_, sampleRate_);
    const float pitchCoef = decayCoefficient(0.012f + 0.09f * (1.0f - punch_), sampleRate_);
    const float driveGain = 1.0f + 6.0f * drive_;
    const float cubic = sat_ * 0.66f;
    const float levelComp = 0.85f - 0.28f * sat_;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float pitchCv = readInput(inputs, 1, voice, 0);
        float phase = phase_[voice];
        float amp = amp_[voice];
        float pitchEnv = pitchEnv_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool trigNow = isHigh(readInput(inputs, 0, voice, i));
            if (trigNow && !prevTrig_[voice])
            {
                phase = 0.0f;
                amp = 1.0f;
                pitchEnv = 1.0f;
            }
            prevTrig_[voice] = trigNow;

            const float note = 36.0f + tune_ + pitchCv * 12.0f;
            const float hz = noteToHz(note, 20.0f, 500.0f) * (1.0f + 5.0f * pitchEnv * (0.25f + 0.75f * punch_));
            const float body = std::sin(kTwoPi * phase) * amp;
            phase += std::min(hz, sr * 0.45f) / sr;
            if (phase >= 1.0f) phase -= 1.0f;

            const float driven = body * driveGain;
            const float shaped = std::clamp(driven - cubic * driven * driven * driven, -1.0f, 1.0f);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(shaped * levelComp);

            amp *= ampCoef;
            pitchEnv *= pitchCoef;
        }

        phase_[voice] = phase;
        amp_[voice] = amp;
        pitchEnv_[voice] = pitchEnv;
    }
}

} // namespace abd::axmod::dsp
