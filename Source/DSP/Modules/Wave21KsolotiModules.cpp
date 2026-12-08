#include "Modules/Wave21KsolotiModules.h"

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

double hzFromNote(double note) noexcept
{
    return 440.0 * std::exp2((note - 69.0) / 12.0);
}

// Coeficientes del filtro de estado variable en forma topologica (TPT).
struct SvfCoefs
{
    float a1;
    float a2;
    float a3;
    float damping;
};

SvfCoefs svfCoefs(double hz, float resonance, double sampleRate) noexcept
{
    const double rate = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    const double g = std::tan(kPi * std::clamp(hz, 20.0, rate * 0.45) / rate);
    const double damping = 1.0 / (0.5 + static_cast<double>(std::clamp(resonance, 0.0f, 1.0f)) * 11.5);
    const double a1 = 1.0 / (1.0 + g * (g + damping));
    const double a2 = g * a1;
    return { static_cast<float>(a1), static_cast<float>(a2), static_cast<float>(g * a2),
             static_cast<float>(damping) };
}

// Frecuencia de corte en semitonos sobre 1 kHz, con el CV sumando +-24 semitonos.
double cutoffFromSemitones(float semitones) noexcept
{
    return 1000.0 * std::exp2(static_cast<double>(semitones) / 12.0);
}

} // namespace

// ------------------------------------------------------------------- Bandpass ---

void BandpassModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void BandpassModule::reset() noexcept
{
    for (auto& voice : ic_) voice.fill(0.0f);
}

void BandpassModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::bandpass_pitch: pitch_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::bandpass_reso: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void BandpassModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        // El objeto original recalcula los coeficientes a ritmo de bloque.
        const float semitones = pitch_ + readInput(inputs, 1, voice, 0) * 24.0f;
        const float reso = resonance_ + readInput(inputs, 2, voice, 0);
        const SvfCoefs c = svfCoefs(cutoffFromSemitones(semitones), reso, sampleRate_);
        float ic1 = ic_[voice][0];
        float ic2 = ic_[voice][1];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in = readInput(inputs, 0, voice, i);
            const float v3 = in - ic2;
            const float v1 = c.a1 * ic1 + c.a2 * v3;
            const float v2 = ic2 + c.a2 * ic1 + c.a3 * v3;
            ic1 = 2.0f * v1 - ic1;
            ic2 = 2.0f * v2 - ic2;
            // La rama de paso banda con ganancia unitaria en el pico.
            outputs[0].data[voice][i] = PortBus::sanitizeSample(v1 * c.damping);
        }

        ic_[voice][0] = PortBus::sanitizeSample(ic1);
        ic_[voice][1] = PortBus::sanitizeSample(ic2);
    }
}

// ------------------------------------------------------------------- Highpass ---

void HighpassModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void HighpassModule::reset() noexcept
{
    for (auto& voice : ic_) voice.fill(0.0f);
}

void HighpassModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::highpass_pitch: pitch_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::highpass_reso: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void HighpassModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        const float semitones = pitch_ + readInput(inputs, 1, voice, 0) * 24.0f;
        const float reso = resonance_ + readInput(inputs, 2, voice, 0);
        const SvfCoefs c = svfCoefs(cutoffFromSemitones(semitones), reso, sampleRate_);
        float ic1 = ic_[voice][0];
        float ic2 = ic_[voice][1];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in = readInput(inputs, 0, voice, i);
            const float v3 = in - ic2;
            const float v1 = c.a1 * ic1 + c.a2 * v3;
            const float v2 = ic2 + c.a2 * ic1 + c.a3 * v3;
            ic1 = 2.0f * v1 - ic1;
            ic2 = 2.0f * v2 - ic2;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(in - c.damping * v1 - v2);
        }

        ic_[voice][0] = PortBus::sanitizeSample(ic1);
        ic_[voice][1] = PortBus::sanitizeSample(ic2);
    }
}

// ------------------------------------------------------------- Parametric EQ ---

void ParaEqModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void ParaEqModule::reset() noexcept
{
    for (auto& voice : z_)
        for (auto& channel : voice) channel.fill(0.0f);
}

void ParaEqModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::para_eq_pitch: pitch_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::para_eq_reso: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::para_eq_gain: gain_ = std::clamp(value, -1.0f, 1.0f); break;
        case spec::ParamId::para_eq_fx2: doubleFreq_ = (value >= 0.5f) ? 1.0f : 0.0f; break;
        case spec::ParamId::para_eq_on: bypass_ = (value < 0.5f); break;
        default: break;
    }
}

void ParaEqModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 2, channels);

    if (bypass_)
    {
        for (std::uint32_t voice = 0; voice < channels; ++voice)
        {
            for (std::uint32_t i = 0; i < n; ++i)
            {
                outputs[0].data[voice][i] = PortBus::sanitizeSample(readInput(inputs, 0, voice, i));
                outputs[1].data[voice][i] = PortBus::sanitizeSample(readInput(inputs, 1, voice, i));
            }
        }
        return;
    }

    // Banda de pico tipo RBJ: el conmutador Fx2 dobla la frecuencia central.
    const double hz = cutoffFromSemitones(pitch_ + (doubleFreq_ > 0.5f ? 12.0f : 0.0f));
    const double rate = sampleRate_;
    const double w0 = 2.0 * kPi * std::clamp(hz, 20.0, rate * 0.45) / rate;
    const double q = 0.5 + static_cast<double>(resonance_) * 11.5;
    const double alpha = std::sin(w0) / (2.0 * q);
    const double a = std::pow(10.0, static_cast<double>(gain_) * 0.5);
    const double a0 = 1.0 + alpha / a;
    const double b0 = (1.0 + alpha * a) / a0;
    const double b1 = (-2.0 * std::cos(w0)) / a0;
    const double b2 = (1.0 - alpha * a) / a0;
    const double a1 = (-2.0 * std::cos(w0)) / a0;
    const double a2 = (1.0 - alpha / a) / a0;
    coefs_ = { static_cast<float>(b0), static_cast<float>(b1), static_cast<float>(b2),
               static_cast<float>(a1), static_cast<float>(a2) };

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t ch = 0; ch < 2; ++ch)
        {
            float z1 = z_[voice][ch][0];
            float z2 = z_[voice][ch][1];
            for (std::uint32_t i = 0; i < n; ++i)
            {
                const float in = readInput(inputs, static_cast<std::uint16_t>(ch), voice, i);
                const float out = coefs_[0] * in + z1;
                z1 = coefs_[1] * in - coefs_[3] * out + z2;
                z2 = coefs_[2] * in - coefs_[4] * out;
                outputs[ch].data[voice][i] = PortBus::sanitizeSample(out);
            }
            z_[voice][ch][0] = PortBus::sanitizeSample(z1);
            z_[voice][ch][1] = PortBus::sanitizeSample(z2);
        }
    }
}

// --------------------------------------------------------------------- Phasor ---

void PhasorModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void PhasorModule::reset() noexcept { phase_.fill(0.0); }

void PhasorModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::phasor_pitch) pitch_ = std::clamp(value, -24.0f, 24.0f);
}

void PhasorModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(pitch_)
                                + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            const double increment = hzFromNote(note) / sampleRate_
                                     + static_cast<double>(readInput(inputs, 1, voice, i));
            phase += increment;
            phase -= std::floor(phase);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(phase));
        }
        phase_[voice] = phase;
    }
}

// ------------------------------------------------------------ AHD envelope ---

void EnvAhdModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void EnvAhdModule::reset() noexcept
{
    value_.fill(0.0f); holdRemaining_.fill(0.0f);
}

void EnvAhdModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::env_ahd_attack: attack_ = std::clamp(value, 0.001f, 10.0f); break;
        case spec::ParamId::env_ahd_hold: hold_ = std::clamp(value, 0.0f, 10.0f); break;
        case spec::ParamId::env_ahd_decay: decay_ = std::clamp(value, 0.001f, 10.0f); break;
        default: break;
    }
}

void EnvAhdModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4); // trig attack hold decay (+ vca in/cv separado)
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        // Los CV de tiempo alargan o acortan cada tramo en cuatro octavas; `hold_cv` suma segundos.
        const float attackTime = std::clamp(attack_ * std::exp2(readInput(inputs, 1, voice, 0) * 4.0f), 0.001f, 20.0f);
        const float decayTime = std::clamp(decay_ * std::exp2(readInput(inputs, 3, voice, 0) * 4.0f), 0.001f, 20.0f);
        const float stepUp = static_cast<float>(1.0 / (static_cast<double>(attackTime) * sampleRate_));
        const float stepDown = static_cast<float>(1.0 / (static_cast<double>(decayTime) * sampleRate_));
        const float dt = static_cast<float>(1.0 / sampleRate_);
        float value = value_[voice]; float holdRemaining = holdRemaining_[voice];

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool gate = isHigh(readInput(inputs, 0, voice, i));
            const float holdCv = readInput(inputs, 2, voice, i); const float holdTime = std::clamp(hold_ + holdCv, 0.0f, 10.0f);

            if (value >= 1.0f)
            {
                if (holdRemaining > 0.0f) { holdRemaining = std::max(0.0f, holdRemaining - dt); outputs[0].data[voice][i] = 1.0f; continue; }
                if (gate) { outputs[0].data[voice][i] = 1.0f; continue; } // hold + gate: max de ambos
                value = std::max(0.0f, value - stepDown); outputs[0].data[voice][i] = PortBus::sanitizeSample(value); continue;
            }

            if (gate)
            {
                value = std::min(1.0f, value + stepUp);
                if (value >= 1.0f) { value = 1.0f; holdRemaining = holdTime; if (holdRemaining > 0.0f) holdRemaining = std::max(0.0f, holdRemaining - dt); }
            }
            else value = std::max(0.0f, value - stepDown);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(value);
        }

        value_[voice] = value; holdRemaining_[voice] = holdRemaining;
    }
}

// --------------------------------------------------------------------- OR gate ---

void GateOrModule::prepare(double, std::uint32_t) noexcept { reset(); }
void GateOrModule::reset() noexcept {}
void GateOrModule::setParam(spec::ParamId, float) noexcept {}

void GateOrModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const bool open = isHigh(readInput(inputs, 0, voice, i)) || isHigh(readInput(inputs, 1, voice, i));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(open ? 1.0f : 0.0f);
        }
    }
}

// ------------------------------------------------------------------- CV scenes ---

void CvScenesModule::prepare(double, std::uint32_t) noexcept { reset(); }

void CvScenesModule::reset() noexcept
{
    for (std::size_t i = 0; i < scenes_.size(); ++i)
        scenes_[i] = static_cast<float>(i) / static_cast<float>(scenes_.size() - 1);
}

void CvScenesModule::setParam(spec::ParamId param, float value) noexcept
{
    const float clamped = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::cv_scenes_preset_1: scenes_[0] = clamped; break;
        case spec::ParamId::cv_scenes_preset_2: scenes_[1] = clamped; break;
        case spec::ParamId::cv_scenes_preset_3: scenes_[2] = clamped; break;
        case spec::ParamId::cv_scenes_preset_4: scenes_[3] = clamped; break;
        case spec::ParamId::cv_scenes_preset_5: scenes_[4] = clamped; break;
        case spec::ParamId::cv_scenes_preset_6: scenes_[5] = clamped; break;
        case spec::ParamId::cv_scenes_preset_7: scenes_[6] = clamped; break;
        case spec::ParamId::cv_scenes_preset_8: scenes_[7] = clamped; break;
        default: break;
    }
}

void CvScenesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            // SELECT normalizado 0..1 reparte las ocho escenas guardadas.
            const float select = std::clamp(readInput(inputs, 0, voice, i), 0.0f, 1.0f);
            const std::uint32_t index = std::min<std::uint32_t>(7u, static_cast<std::uint32_t>(select * 8.0f));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(scenes_[index]);
        }
    }
}

// --------------------------------------------------------------- Window shaper ---

void WindowShapeModule::prepare(double, std::uint32_t) noexcept { reset(); }
void WindowShapeModule::reset() noexcept {}
void WindowShapeModule::setParam(spec::ParamId, float) noexcept {}

void WindowShapeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double phase = static_cast<double>(std::clamp(readInput(inputs, 0, voice, i), 0.0f, 1.0f));
            const double window = 0.5 * (1.0 - std::cos(2.0 * kPi * phase));
            outputs[0].data[voice][i] = PortBus::sanitizeSample(static_cast<float>(window));
        }
    }
}

// ------------------------------------------------------------------- PM sine ---

void PmSineModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void PmSineModule::reset() noexcept
{
    phase_.fill(0.0);
    prevSync_.fill(0.0f);
}

void PmSineModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::pm_sine_freq) frequency_ = std::clamp(value, 0.0f, 0.5f);
}

void PmSineModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        float prevSync = prevSync_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            // Sync duro: el flanco de subida reinicia el ciclo antes de leer la muestra.
            const float sync = readInput(inputs, 2, voice, i);
            if (sync > 0.0f && prevSync <= 0.0f) phase = 0.0;
            prevSync = sync;

            const double increment = static_cast<double>(frequency_)
                                     + static_cast<double>(readInput(inputs, 0, voice, i));
            // La entrada PM desplaza la fase leida, no la que acumula el oscilador.
            double readout = phase + static_cast<double>(readInput(inputs, 1, voice, i));
            readout -= std::floor(readout);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                static_cast<float>(std::sin(2.0 * kPi * readout)));
            phase += increment;
            phase -= std::floor(phase);
        }
        phase_[voice] = phase;
        prevSync_[voice] = prevSync;
    }
}

// ------------------------------------------------------- Note to frequency ---

void NoteToHzModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void NoteToHzModule::reset() noexcept {}
void NoteToHzModule::setParam(spec::ParamId, float) noexcept {}

void NoteToHzModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double note = 60.0 + static_cast<double>(readInput(inputs, 0, voice, i)) * 12.0;
            outputs[0].data[voice][i] = PortBus::sanitizeSample(
                static_cast<float>(hzFromNote(note) / sampleRate_));
        }
    }
}

} // namespace abd::axmod::dsp
