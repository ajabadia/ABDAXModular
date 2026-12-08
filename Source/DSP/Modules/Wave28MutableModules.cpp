// Wave 28: Mutable Instruments desktop-only ports.
//
// Portions of this file are adapted from the eurorack-master sources by
// Emilie Gillet (Mutable Instruments), distributed under the MIT licence:
//
//   Copyright 2015-2018 Emilie Gillet.
//
// This file is MIT licensed. The Grids drum patterns live in
// Wave28GridsPatterns.{h,cpp} and are original to this project (also MIT);
// none of the Grids firmware data is copied.
//
//   Permission is hereby granted, free of charge, to any person obtaining a
//   copy of this software and associated documentation files (the "Software"),
//   to deal in the Software without restriction, including without limitation
//   the rights to use, copy, modify, merge, publish, distribute, sublicense,
//   and/or sell copies of the Software, and to permit persons to whom the
//   Software is furnished to do so, subject to the following conditions:
//
//   The above copyright notice and this permission notice shall be included in
//   all copies or substantial portions of the Software.
//
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
//   THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
//   FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
//   DEALINGS IN THE SOFTWARE.
//
// The DSP keeps the musical behaviour of the originals (model topology, DEJA
// VU register, slope shapes, ladder feedback, topographic triggers) while
// fitting the fixed-state, no-allocation module contract.

#include "Modules/Wave28MutableModules.h"

#include "Modules/Wave28GridsPatterns.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstdio>
#include <cstdint>

namespace abd::axmod::dsp {

namespace {

inline constexpr double kTwoPi = 6.28318530717958647692;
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

double hzFromNote(double note) noexcept
{
    return 440.0 * std::exp2((note - 69.0) / 12.0);
}

std::uint32_t nextWord(std::uint32_t& state) noexcept
{
    state = state * 1664525u + 1013904223u;
    return state;
}

float random01(std::uint32_t& state) noexcept
{
    return static_cast<float>(nextWord(state) >> 8) * (1.0f / 16777216.0f);
}

float noiseFrom(std::uint32_t& state) noexcept
{
    return random01(state) * 2.0f - 1.0f;
}

double wrap01(double value) noexcept
{
    return value - std::floor(value);
}

float clampState(float value) noexcept
{
    return std::clamp(value, -8.0f, 8.0f);
}

float onePoleCoefficient(double hz, double sampleRate) noexcept
{
    const double rate = std::clamp(hz / std::max(sampleRate, 1.0), 0.0, 0.49);
    return static_cast<float>(1.0 - std::exp(-kTwoPi * rate));
}

} // namespace

// ----------------------------------------------------------------- mi_plaits ---
// Adaptador directo sobre plaits::Voice (vendor/plaits, recursos completos). El
// firmware esta escrito para 47872,34 Hz: se renderiza a esa frecuencia interna
// y se remuestrea a la del host, de modo que tono, filtros y envolventes no
// dependen del rate del proyecto. Por encima de la rate interna basta la
// interpolacion lineal; por debajo (44,1 kHz y menos) se usa un sinc enventanado
// polifasico para que el contenido de 22-24 kHz no se pliegue sobre la banda.
//
// Coste por modelo: el motor 14 (Chord) es el mas caro del registro porque cada
// muestra renderiza kChordNumVoices (4 notas + 1), cada una con un oscilador de
// wavetable y un divide-down, es decir 10 osciladores por voz y por muestra: a
// 16 voces medía un 46 % y era el unico que rozaba el presupuesto del 50 %. No
// se recorta el motor a proposito: saltarse notas o bajar la tabla cambiaria el
// timbre del acorde. La mitigacion es el techo de voces por modelo (abajo): el
// acorde procesa como mucho 8 voces, que medidas con PLAITS_MODEL son 24,3 %
// (12,6 % con 4 y 3,2 % con 1 segun PLAITS_CHORD_LIMIT), y en monofonia la
// salida es identica bit a bit con cualquier limite.
//
// Ademas del parametro `voices`, cada modelo tiene un techo propio
// (modelVoiceCeiling): declarado en specs/modules/mi_plaits.module.json
// (`polyphonyCeilings`, generado en spec::kPolyphonyCeilings) a partir de las
// medidas con PLAITS_MODEL. Los seis motores que pasan del 14 % de CPU a 16
// voces no ganan nada con mas polifonia, asi que el limite efectivo es
// min(voices del parche, techo). Los motores baratos (<= 12,8 %) conservan las
// 16 voces.

namespace {

inline constexpr double kPlaitsRate = 47872.34;

// Bessel I0 por serie: la ventana Kaiser del interpolador evita depender de
// std::cyl_bessel_i, que no esta en todos los toolchains del proyecto.
double besselI0(double z) noexcept
{
    double sum = 1.0;
    double term = 1.0;
    const double quarter = 0.25 * z * z;
    for (int k = 1; k < 40; ++k)
    {
        term *= quarter / (static_cast<double>(k) * static_cast<double>(k));
        sum += term;
        if (term < 1.0e-12 * sum) break;
    }
    return sum;
}

} // namespace

void MiPlaitsModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = std::clamp(sampleRate, 8000.0, 384000.0);
    // Solo al decimar hay contenido que se plegaria dentro de la banda audible.
    antiAlias_ = sampleRate_ < kPlaitsRate;
    if (antiAlias_) buildResampleTable();
    reset();
}

void MiPlaitsModule::buildResampleTable() noexcept
{
    // Sinc enventanado (Kaiser) con el corte en el 90 % del Nyquist del host,
    // medido sobre la rate interna: lo que caeria plegado al decimar ya viene
    // atenuado, y a 44,1 kHz la perdida queda por encima de 19 kHz.
    const double fc = std::min(0.45, 0.45 * sampleRate_ / kPlaitsRate);
    constexpr double kBeta = 5.0;
    constexpr double kResamplePi = 3.14159265358979323846;
    const double windowNorm = 1.0 / besselI0(kBeta);
    for (int phase = 0; phase < kResamplePhases; ++phase)
    {
        const double frac = static_cast<double>(phase) / static_cast<double>(kResamplePhases);
        float* row = resampleTable_.data() + static_cast<std::size_t>(phase) * kResampleTaps;
        double sum = 0.0;
        for (int tap = 0; tap < kResampleTaps; ++tap)
        {
            const double t = frac - static_cast<double>(tap - (kResampleHalf - 1));
            const double arg = 2.0 * fc * t;
            const double sinc = std::fabs(arg) < 1.0e-9
                ? 1.0 : std::sin(kResamplePi * arg) / (kResamplePi * arg);
            const double r = t / static_cast<double>(kResampleHalf);
            const double window = std::fabs(r) >= 1.0
                ? 0.0 : besselI0(kBeta * std::sqrt(1.0 - r * r)) * windowNorm;
            const double h = 2.0 * fc * sinc * window;
            row[tap] = static_cast<float>(h);
            sum += h;
        }
        // Ganancia unitaria en continua para cada fase.
        const float scale = sum > 0.0 ? static_cast<float>(1.0 / sum) : 1.0f;
        for (int tap = 0; tap < kResampleTaps; ++tap) row[tap] *= scale;
    }
}

void MiPlaitsModule::reset() noexcept
{
    for (std::uint32_t v = 0; v < kVoices; ++v)
    {
        VoiceSlot& slot = voices_[v];
        slot.allocator.Init(arena_.data() + static_cast<std::size_t>(v) * kArenaBytes, kArenaBytes);
        slot.voice.Init(&slot.allocator);
        slot.previousGate = 0.0f;
        slot.produced = 0;
        // El interpolador lee unas muestras por detras del indice actual; el
        // ring se limpia para que ese arranque no recicle audio de antes.
        for (std::uint32_t frame = 0; frame < kRingFrames; ++frame)
        {
            slot.out[frame] = 0.0f;
            slot.aux[frame] = 0.0f;
        }
    }
    sourcePosition_ = 0.0;
    produced_ = 0;
}

void MiPlaitsModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_plaits_model: model_ = std::clamp(value, 0.0f, static_cast<float>(kModels - 1)); break;
        case spec::ParamId::mi_plaits_harmonics: harmonics_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_plaits_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_plaits_morph: morph_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_plaits_lpg_decay: lpgDecay_ = std::clamp(value, 0.0f, 127.0f); break;
        // `voices` (1-16, 16 por defecto) es el limite de polifonia del parche;
        // recorta cuantas voces se procesan sin cambiar lo que hace cada voz.
        case spec::ParamId::mi_plaits_voices:
            setPolyphonyLimit(static_cast<std::uint32_t>(
                std::clamp(static_cast<int>(std::lround(value)), 1, static_cast<int>(kVoices))));
            break;
        default: break;
    }
}

void MiPlaitsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    // El limite recorta las voces pedidas; cada voz restante suena igual, de modo
    // que en monofonia la salida es identica con cualquier limite. El techo por
    // modelo se aplica al final, asi que el parametro `voices` del parche no
    // puede pedir mas voces de las que el motor caro aprovecha.
    const int model = std::clamp(static_cast<int>(std::lround(model_)), 0, static_cast<int>(kModels) - 1);
    const std::uint32_t channels = std::max<std::uint32_t>(1, std::min(
        std::min(polyVoiceCount(inputs, 5), polyphonyLimit_),
        modelVoiceCeiling(static_cast<std::uint32_t>(model))));
    setOutputChannels(outputs, 2, channels);
    if (n == 0) return;

    const double step = kPlaitsRate / sampleRate_;
    const double start = sourcePosition_;
    const int lastSample = static_cast<int>(n) - 1;
    // Con sinc hacen falta kResampleHalf muestras por delante del indice i0;
    // con interpolacion lineal, una.
    const bool antiAlias = antiAlias_;
    const int lookahead = antiAlias ? kResampleHalf : 1;

    // El firmware usa el decay del LPG de 50 ms (0) a un golpe seco (1); el
    // control del modulo mantiene su sentido: 0 corto, 127 largo.
    const float decay = 1.0f - lpgDecay_ * (1.0f / 127.0f);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceSlot& slot = voices_[voice];

        // Una voz que no sono en bloques anteriores se pone al dia para que su
        // motor y su ring compartan la misma linea temporal.
        while (slot.produced < produced_)
        {
            const int chunk = std::min<int>(static_cast<int>(plaits::kBlockSize), produced_ - slot.produced);
            const int hostIndex = 0;
            plaits::Patch patch{};
            patch.note = 60.0f + readInput(inputs, 0, voice, hostIndex) * 12.0f;
            patch.harmonics = std::clamp((harmonics_ + readInput(inputs, 4, voice, hostIndex) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
            patch.timbre = std::clamp((timbre_ + readInput(inputs, 2, voice, hostIndex) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
            patch.morph = std::clamp((morph_ + readInput(inputs, 3, voice, hostIndex) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
            patch.engine = model;
            patch.decay = decay;
            patch.lpg_colour = 0.5f;
            plaits::Modulations mods{};
            mods.level_patched = true;
            mods.trigger_patched = true;
            plaits::Voice::Frame frames[plaits::kMaxBlockSize]{};
            slot.voice.Render(patch, mods, frames, static_cast<std::size_t>(chunk));
            for (int i = 0; i < chunk; ++i)
            {
                slot.out[(slot.produced + i) % kRingFrames] = static_cast<float>(frames[i].out) * (1.0f / 32768.0f);
                slot.aux[(slot.produced + i) % kRingFrames] = static_cast<float>(frames[i].aux) * (1.0f / 32768.0f);
            }
            slot.produced += chunk;
        }

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const double x = start + static_cast<double>(i) * step;
            const int i0 = static_cast<int>(std::floor(x));

            // Renderiza solo las tramas internas que aun no existen, sin perder
            // las de sobra: el motor avanza justo lo que se consume.
            while (slot.produced <= i0 + lookahead)
            {
                const int hostIndex = std::clamp(
                    static_cast<int>(std::floor((static_cast<double>(slot.produced) - start) / step)),
                    0, lastSample);
                const float gate = readInput(inputs, 1, voice, static_cast<std::uint32_t>(hostIndex)) > 0.5f ? 1.0f : 0.0f;
                slot.previousGate = gate;

                plaits::Patch patch{};
                patch.note = 60.0f + readInput(inputs, 0, voice, static_cast<std::uint32_t>(hostIndex)) * 12.0f;
                patch.harmonics = std::clamp(
                    (harmonics_ + readInput(inputs, 4, voice, static_cast<std::uint32_t>(hostIndex)) * 127.0f) * (1.0f / 127.0f),
                    0.0f, 1.0f);
                patch.timbre = std::clamp(
                    (timbre_ + readInput(inputs, 2, voice, static_cast<std::uint32_t>(hostIndex)) * 127.0f) * (1.0f / 127.0f),
                    0.0f, 1.0f);
                patch.morph = std::clamp(
                    (morph_ + readInput(inputs, 3, voice, static_cast<std::uint32_t>(hostIndex)) * 127.0f) * (1.0f / 127.0f),
                    0.0f, 1.0f);
                patch.frequency_modulation_amount = 0.0f;
                patch.timbre_modulation_amount = 0.0f;
                patch.morph_modulation_amount = 0.0f;
                patch.engine = model;
                patch.decay = decay;
                patch.lpg_colour = 0.5f;

                plaits::Modulations mods{};
                mods.level = gate;
                mods.trigger = gate; // la puerta completa: Voice detecta el flanco
                mods.trigger_patched = true;
                mods.level_patched = true;

                const int room = static_cast<int>(kRingFrames) - (lookahead + 1) - (slot.produced - i0);
                const int chunk = std::clamp(std::min<int>(static_cast<int>(plaits::kBlockSize), room), 1, static_cast<int>(plaits::kMaxBlockSize));
                plaits::Voice::Frame frames[plaits::kMaxBlockSize]{};
                slot.voice.Render(patch, mods, frames, static_cast<std::size_t>(chunk));
                for (int k = 0; k < chunk; ++k)
                {
                    slot.out[(slot.produced + k) % kRingFrames] = static_cast<float>(frames[k].out) * (1.0f / 32768.0f);
                    slot.aux[(slot.produced + k) % kRingFrames] = static_cast<float>(frames[k].aux) * (1.0f / 32768.0f);
                }
                slot.produced += chunk;
            }

            const float frac = static_cast<float>(x - static_cast<double>(i0));
            if (antiAlias)
            {
                int phase = static_cast<int>(frac * static_cast<float>(kResamplePhases));
                if (phase >= kResamplePhases) phase = kResamplePhases - 1;
                const float* row = resampleTable_.data()
                    + static_cast<std::size_t>(phase) * kResampleTaps;
                const int base = i0 - (kResampleHalf - 1);
                float left = 0.0f;
                float right = 0.0f;
                for (int tap = 0; tap < kResampleTaps; ++tap)
                {
                    const int index = (base + tap + static_cast<int>(kRingFrames))
                        & (static_cast<int>(kRingFrames) - 1);
                    left += slot.out[index] * row[tap];
                    right += slot.aux[index] * row[tap];
                }
                outputs[0].data[voice][i] = left;
                outputs[1].data[voice][i] = right;
            }
            else
            {
                const float a0 = slot.out[i0 % kRingFrames];
                const float b0 = slot.out[(i0 + 1) % kRingFrames];
                const float a1 = slot.aux[i0 % kRingFrames];
                const float b1 = slot.aux[(i0 + 1) % kRingFrames];
                outputs[0].data[voice][i] = a0 + (b0 - a0) * frac;
                outputs[1].data[voice][i] = a1 + (b1 - a1) * frac;
            }
        }
    }

    sourcePosition_ = start + static_cast<double>(n) * step;
    produced_ = voices_[0].produced;
}

// ---------------------------------------------------------------- mi_marbles ---

void MiMarblesModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MiMarblesModule::reset() noexcept
{
    reg_.fill(0.5f);
    phase_ = 0.0;
    x_ = 0.0f;
    y_ = 0.0f;
    regPos_ = 0;
    tPulse_ = 0;
    prevClock_ = 0.0f;
    rng_ = 0x2545F491u;
}

void MiMarblesModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_marbles_rate: rate_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_marbles_deja_vu: dejaVu_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_marbles_spread: spread_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_marbles_bias: bias_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_marbles_steps: steps_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiMarblesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 3, 1);

    const double sr = sampleRate_;
    const float sp = spread_ * (1.0f / 127.0f);
    const float bn = bias_ * (1.0f / 127.0f);
    const double rateHz = 0.25 * std::pow(64.0, static_cast<double>(rate_) / 127.0);
    const float levelCount = 1.0f + std::round((steps_ * (1.0f / 127.0f)) * 23.0f);
    const float slewCoeff = 0.0015f + (1.0f - sp) * 0.03f;
    const std::uint32_t pulseWidth = static_cast<std::uint32_t>(0.004 * sr);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float clock = readInput(inputs, 0, 0, i);
        bool tick = clock > 0.5f && prevClock_ <= 0.5f;
        prevClock_ = clock;

        phase_ += rateHz / sr;
        if (phase_ >= 1.0)
        {
            phase_ -= 1.0;
            tick = true;
        }

        if (tick)
        {
            // DEJA VU: with probability d the register returns the value it
            // holds; otherwise a fresh draw replaces it (Marbles' shift
            // register behaviour).
            const float d = dejaVu_ * (1.0f / 127.0f);
            float value = (random01(rng_) < d) ? reg_[regPos_] : random01(rng_);
            reg_[regPos_] = value;
            regPos_ = (regPos_ + 1u) % kRegisterSize;

            // Bias skews the uniform draw; spread blends between the bias
            // centre and the full -1..1 excursion.
            const float shaped = (bn < 0.5f)
                ? std::pow(value, 1.0f + (0.5f - bn) * 6.0f)
                : 1.0f - std::pow(1.0f - value, 1.0f + (bn - 0.5f) * 6.0f);
            const float center = bn * 2.0f - 1.0f;
            float normalized = center + sp * ((shaped * 2.0f - 1.0f) - center);
            if (levelCount >= 2.0f)
            {
                normalized = std::round(normalized * (levelCount - 1.0f) * 0.5f) * 2.0f / (levelCount - 1.0f);
            }
            x_ = normalized * 5.0f;
            if (random01(rng_) < 0.2f + 0.8f * sp) tPulse_ = pulseWidth;
        }

        y_ += slewCoeff * (x_ - y_);
        if (tPulse_ > 0u) --tPulse_;

        outputs[0].data[0][i] = tPulse_ > 0u ? 1.0f : 0.0f;
        outputs[1].data[0][i] = PortBus::sanitizeSample(x_);
        outputs[2].data[0][i] = PortBus::sanitizeSample(y_);
    }
}

// ------------------------------------------------------------------ mi_tides ---

void MiTidesModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MiTidesModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void MiTidesModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_tides_mode: mode_ = std::clamp(value, 0.0f, 2.0f); break;
        case spec::ParamId::mi_tides_range: range_ = std::clamp(value, 0.0f, 3.0f); break;
        case spec::ParamId::mi_tides_frequency: frequency_ = std::clamp(value, -5.0f, 5.0f); break;
        case spec::ParamId::mi_tides_shape: shape_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_tides_slope: slope_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_tides_smoothness: smoothness_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_tides_shift: shift_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiTidesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 4, channels);

    const double sr = sampleRate_;
    const int mode = static_cast<int>(std::lround(mode_));
    static constexpr double kRangeHz[4] = { 0.1, 0.5, 2.0, 20.0 };
    const double baseHz = kRangeHz[static_cast<std::uint32_t>(std::clamp(range_, 0.0f, 3.0f))];
    const float shapeN = shape_ * (1.0f / 127.0f);
    const float slopeN = slope_ * (1.0f / 127.0f);
    const float shiftN = shift_ * (1.0f / 127.0f);
    const double smoothTau = 0.0005 * std::pow(200.0, static_cast<double>(smoothness_) / 127.0);
    const float smoothCoeff = static_cast<float>(1.0 - std::exp(-1.0 / (smoothTau * sr)));
    const double exponent = std::pow(4.0, 0.5 - static_cast<double>(shapeN));

    const auto shapedPhase = [&](double phase) {
        const double rise = 0.05 + 0.9 * static_cast<double>(slopeN);
        double q = phase < rise ? phase / rise : 1.0 - (phase - rise) / (1.0 - rise);
        q = std::pow(std::clamp(q, 0.0, 1.0), exponent);
        return static_cast<float>(q);
    };

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float freqCv = readInput(inputs, 2, voice, 0);
        const double hz = std::clamp(baseHz * std::exp2(static_cast<double>(frequency_)
            + static_cast<double>(freqCv)), 0.001, sr * 0.4);
        const double inc = hz / sr;

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float trig = readInput(inputs, 0, voice, i);
            const float clock = readInput(inputs, 1, voice, i);
            const bool gate = trig > 0.5f;
            const bool clockEdge = clock > 0.5f && st.prevClock <= 0.5f;
            st.prevClock = clock;

            switch (mode)
            {
                case 0: // AD: one shot per trigger.
                    if (gate && st.prevTrig <= 0.5f) { st.phase = 0.0; st.running = true; }
                    if (st.running)
                    {
                        st.phase += inc;
                        if (st.phase >= 1.0) { st.phase = 1.0; st.running = false; }
                    }
                    break;
                case 1: // AR: rise while the gate is high, fall when it opens.
                    if (gate) st.phase += inc;
                    else st.phase -= inc * 0.5;
                    st.phase = std::clamp(st.phase, 0.0, 1.0);
                    break;
                default: // Loop: free running, resynced by the clock.
                    if (clockEdge) st.phase = 0.0;
                    st.phase = wrap01(st.phase + inc);
                    break;
            }
            st.prevTrig = trig;

            const float target = shapedPhase(st.phase);
            st.smooth += smoothCoeff * (target - st.smooth);
            const float env = std::clamp(st.smooth, 0.0f, 1.0f);
            const float shifted = shapedPhase(wrap01(st.phase + static_cast<double>(shiftN)));

            outputs[0].data[voice][i] = PortBus::sanitizeSample(env);
            outputs[1].data[voice][i] = PortBus::sanitizeSample(2.0f * env - 1.0f);
            outputs[2].data[voice][i] = PortBus::sanitizeSample(1.0f - env);
            outputs[3].data[voice][i] = PortBus::sanitizeSample(2.0f * shifted - 1.0f);
        }
    }
}

namespace {

// lut_bipolar_fold de warps/resources (MIT), cuantizada a int16: es la curva
// de plegado del algoritmo FOLD, muestreada de timbre.raw como en
// lookup_tables.py. El indice util va de -1 a 1 sobre 4096 puntos.
const std::int16_t kWarpsFold[4097] = {
    -28436, -28436, -28435, -28435, -28435, -28434, -28434, -28433, -28433, -28433, -28432, -28432, -28431, -28431, -28431, -28430, -28430, -28429, -28429, -28429, -28428, -28428, -28427, -28427,
    -28427, -28426, -28426, -28426, -28425, -28425, -28425, -28424, -28424, -28424, -28424, -28423, -28423, -28423, -28422, -28422, -28422, -28421, -28421, -28421, -28420, -28420, -28419, -28419,
    -28418, -28418, -28417, -28417, -28416, -28416, -28416, -28415, -28415, -28414, -28414, -28413, -28413, -28412, -28412, -28411, -28411, -28410, -28410, -28410, -28409, -28409, -28408, -28408,
    -28408, -28407, -28407, -28407, -28406, -28406, -28406, -28405, -28405, -28405, -28405, -28404, -28404, -28403, -28403, -28402, -28402, -28401, -28401, -28400, -28400, -28399, -28399, -28398,
    -28398, -28397, -28397, -28397, -28396, -28396, -28396, -28395, -28395, -28395, -28394, -28394, -28394, -28393, -28393, -28393, -28392, -28392, -28391, -28391, -28390, -28390, -28389, -28389,
    -28388, -28388, -28387, -28387, -28386, -28386, -28385, -28385, -28384, -28384, -28383, -28382, -28382, -28381, -28381, -28380, -28380, -28380, -28379, -28379, -28379, -28378, -28378, -28377,
    -28377, -28377, -28376, -28376, -28376, -28375, -28375, -28374, -28374, -28373, -28373, -28372, -28372, -28371, -28370, -28370, -28369, -28369, -28368, -28368, -28367, -28367, -28366, -28366,
    -28365, -28365, -28364, -28363, -28363, -28362, -28362, -28362, -28361, -28361, -28361, -28360, -28360, -28359, -28359, -28359, -28358, -28358, -28357, -28357, -28356, -28356, -28355, -28355,
    -28354, -28354, -28353, -28352, -28352, -28351, -28351, -28350, -28350, -28349, -28348, -28348, -28347, -28347, -28346, -28346, -28345, -28345, -28344, -28344, -28343, -28343, -28343, -28342,
    -28342, -28342, -28341, -28341, -28340, -28340, -28339, -28339, -28338, -28337, -28337, -28336, -28336, -28335, -28335, -28334, -28333, -28333, -28332, -28332, -28331, -28330, -28330, -28329,
    -28329, -28328, -28327, -28327, -28326, -28326, -28325, -28324, -28324, -28323, -28323, -28322, -28321, -28321, -28320, -28320, -28320, -28319, -28319, -28318, -28318, -28318, -28317, -28317,
    -28316, -28316, -28315, -28315, -28314, -28313, -28313, -28312, -28312, -28311, -28310, -28310, -28309, -28308, -28308, -28307, -28307, -28306, -28305, -28305, -28304, -28303, -28303, -28302,
    -28302, -28302, -28301, -28301, -28300, -28300, -28300, -28299, -28299, -28298, -28297, -28297, -28296, -28296, -28295, -28294, -28294, -28293, -28292, -28292, -28291, -28290, -28290, -28289,
    -28289, -28288, -28287, -28287, -28286, -28285, -28285, -28284, -28283, -28283, -28282, -28281, -28281, -28280, -28279, -28279, -28278, -28278, -28277, -28277, -28277, -28276, -28276, -28275,
    -28275, -28274, -28274, -28273, -28272, -28272, -28271, -28270, -28270, -28269, -28268, -28268, -28267, -28266, -28266, -28265, -28264, -28264, -28263, -28262, -28262, -28261, -28261, -28260,
    -28260, -28259, -28259, -28258, -28258, -28257, -28257, -28256, -28256, -28255, -28254, -28254, -28253, -28252, -28252, -28251, -28250, -28249, -28249, -28248, -28247, -28247, -28246, -28245,
    -28245, -28244, -28243, -28242, -28242, -28241, -28240, -28240, -28239, -28238, -28238, -28237, -28236, -28235, -28235, -28234, -28233, -28233, -28232, -28231, -28230, -28230, -28229, -28229,
    -28228, -28228, -28228, -28227, -28227, -28226, -28225, -28225, -28224, -28223, -28222, -28222, -28221, -28220, -28220, -28219, -28218, -28217, -28217, -28216, -28215, -28214, -28214, -28213,
    -28212, -28211, -28211, -28210, -28209, -28208, -28208, -28207, -28206, -28206, -28205, -28205, -28204, -28204, -28203, -28203, -28202, -28202, -28201, -28200, -28199, -28199, -28198, -28197,
    -28196, -28196, -28195, -28194, -28193, -28193, -28192, -28191, -28190, -28189, -28189, -28188, -28187, -28186, -28186, -28185, -28184, -28183, -28183, -28182, -28181, -28180, -28179, -28179,
    -28178, -28177, -28176, -28175, -28175, -28174, -28173, -28172, -28172, -28171, -28170, -28169, -28169, -28168, -28167, -28167, -28166, -28166, -28165, -28165, -28164, -28163, -28163, -28162,
    -28161, -28160, -28159, -28159, -28158, -28157, -28156, -28155, -28154, -28154, -28153, -28152, -28151, -28150, -28150, -28149, -28148, -28147, -28146, -28145, -28145, -28144, -28143, -28142,
    -28141, -28141, -28140, -28139, -28138, -28137, -28136, -28136, -28135, -28134, -28133, -28132, -28131, -28131, -28130, -28130, -28129, -28129, -28128, -28127, -28127, -28126, -28125, -28124,
    -28123, -28122, -28122, -28121, -28120, -28119, -28118, -28117, -28116, -28116, -28115, -28114, -28113, -28112, -28111, -28110, -28110, -28109, -28108, -28107, -28106, -28105, -28104, -28103,
    -28103, -28102, -28101, -28100, -28099, -28098, -28097, -28096, -28095, -28095, -28094, -28093, -28092, -28091, -28090, -28089, -28088, -28087, -28086, -28086, -28085, -28084, -28083, -28082,
    -28081, -28080, -28080, -28079, -28079, -28078, -28077, -28077, -28076, -28075, -28074, -28073, -28072, -28071, -28070, -28070, -28069, -28068, -28067, -28066, -28065, -28064, -28063, -28062,
    -28061, -28060, -28059, -28058, -28057, -28056, -28056, -28055, -28054, -28053, -28052, -28051, -28050, -28049, -28048, -28047, -28046, -28045, -28044, -28043, -28042, -28041, -28040, -28039,
    -28038, -28037, -28036, -28035, -28034, -28034, -28033, -28032, -28031, -28030, -28029, -28028, -28027, -28026, -28025, -28024, -28023, -28022, -28021, -28020, -28019, -28018, -28017, -28016,
    -28015, -28014, -28013, -28012, -28011, -28010, -28009, -28008, -28007, -28006, -28005, -28004, -28003, -28002, -28001, -28000, -27999, -27998, -27997, -27996, -27995, -27994, -27993, -27992,
    -27991, -27989, -27988, -27987, -27986, -27985, -27984, -27983, -27982, -27981, -27980, -27979, -27978, -27977, -27976, -27975, -27974, -27973, -27972, -27971, -27970, -27969, -27968, -27966,
    -27965, -27964, -27963, -27962, -27961, -27960, -27959, -27958, -27957, -27956, -27955, -27954, -27953, -27951, -27950, -27949, -27948, -27947, -27946, -27945, -27944, -27943, -27942, -27941,
    -27939, -27938, -27937, -27936, -27935, -27934, -27933, -27932, -27931, -27929, -27928, -27927, -27926, -27925, -27924, -27923, -27922, -27920, -27919, -27918, -27917, -27916, -27915, -27914,
    -27913, -27911, -27910, -27909, -27908, -27907, -27906, -27905, -27903, -27902, -27901, -27900, -27899, -27898, -27896, -27895, -27894, -27893, -27892, -27891, -27889, -27888, -27887, -27886,
    -27885, -27884, -27882, -27881, -27880, -27879, -27878, -27876, -27875, -27874, -27873, -27872, -27870, -27869, -27868, -27867, -27866, -27864, -27863, -27862, -27861, -27860, -27858, -27857,
    -27856, -27855, -27853, -27852, -27851, -27849, -27847, -27846, -27844, -27843, -27841, -27840, -27839, -27838, -27836, -27835, -27834, -27833, -27831, -27830, -27829, -27828, -27826, -27825,
    -27824, -27822, -27821, -27820, -27819, -27817, -27816, -27815, -27814, -27812, -27811, -27810, -27808, -27807, -27806, -27804, -27803, -27802, -27801, -27799, -27798, -27797, -27795, -27793,
    -27791, -27789, -27788, -27787, -27785, -27784, -27783, -27781, -27780, -27779, -27777, -27776, -27775, -27773, -27772, -27770, -27769, -27768, -27766, -27765, -27764, -27762, -27761, -27759,
    -27757, -27755, -27753, -27752, -27750, -27749, -27748, -27746, -27745, -27744, -27742, -27741, -27739, -27738, -27737, -27735, -27734, -27732, -27731, -27730, -27728, -27727, -27725, -27723,
    -27721, -27719, -27717, -27716, -27714, -27713, -27712, -27710, -27709, -27707, -27706, -27704, -27703, -27701, -27700, -27699, -27697, -27695, -27693, -27691, -27689, -27688, -27686, -27685,
    -27683, -27682, -27680, -27679, -27677, -27676, -27674, -27673, -27671, -27670, -27668, -27666, -27664, -27662, -27660, -27658, -27657, -27655, -27654, -27652, -27651, -27649, -27648, -27646,
    -27644, -27643, -27641, -27639, -27637, -27635, -27633, -27631, -27630, -27628, -27627, -27625, -27623, -27622, -27620, -27619, -27616, -27614, -27612, -27610, -27608, -27607, -27605, -27604,
    -27602, -27600, -27599, -27597, -27595, -27593, -27591, -27589, -27587, -27585, -27583, -27582, -27580, -27578, -27575, -27573, -27571, -27570, -27568, -27566, -27565, -27563, -27561, -27560,
    -27557, -27555, -27553, -27551, -27549, -27547, -27546, -27544, -27542, -27540, -27539, -27537, -27534, -27532, -27530, -27528, -27526, -27524, -27523, -27520, -27518, -27516, -27513, -27512,
    -27510, -27508, -27506, -27504, -27501, -27499, -27497, -27495, -27493, -27492, -27490, -27488, -27486, -27484, -27482, -27479, -27477, -27475, -27473, -27471, -27469, -27467, -27465, -27462,
    -27460, -27458, -27456, -27454, -27452, -27449, -27447, -27445, -27443, -27441, -27439, -27437, -27434, -27431, -27429, -27427, -27425, -27423, -27421, -27418, -27416, -27413, -27412, -27410,
    -27408, -27405, -27403, -27400, -27397, -27395, -27392, -27390, -27388, -27386, -27384, -27381, -27378, -27376, -27374, -27372, -27370, -27367, -27365, -27362, -27359, -27357, -27355, -27353,
    -27351, -27348, -27345, -27343, -27340, -27337, -27334, -27332, -27330, -27328, -27325, -27323, -27320, -27317, -27314, -27312, -27309, -27307, -27305, -27302, -27300, -27297, -27294, -27292,
    -27290, -27288, -27285, -27282, -27279, -27276, -27273, -27270, -27267, -27265, -27262, -27260, -27257, -27255, -27252, -27249, -27246, -27243, -27240, -27238, -27235, -27233, -27231, -27228,
    -27225, -27222, -27219, -27216, -27213, -27210, -27207, -27204, -27202, -27199, -27196, -27193, -27190, -27187, -27184, -27181, -27178, -27175, -27172, -27170, -27167, -27165, -27161, -27158,
    -27155, -27152, -27149, -27146, -27142, -27139, -27136, -27133, -27130, -27126, -27123, -27120, -27118, -27115, -27112, -27109, -27106, -27103, -27099, -27096, -27093, -27089, -27086, -27083,
    -27079, -27076, -27073, -27069, -27066, -27063, -27059, -27056, -27053, -27049, -27046, -27042, -27039, -27035, -27032, -27029, -27026, -27023, -27020, -27017, -27013, -27010, -27006, -27003,
    -26999, -26996, -26992, -26989, -26985, -26982, -26978, -26975, -26971, -26967, -26963, -26958, -26954, -26951, -26947, -26944, -26940, -26936, -26933, -26929, -26925, -26922, -26918, -26914,
    -26911, -26907, -26903, -26899, -26896, -26892, -26888, -26884, -26881, -26877, -26873, -26869, -26864, -26860, -26855, -26852, -26848, -26844, -26840, -26836, -26832, -26828, -26824, -26820,
    -26815, -26810, -26806, -26803, -26799, -26795, -26791, -26787, -26783, -26779, -26774, -26769, -26764, -26760, -26756, -26752, -26748, -26743, -26738, -26734, -26729, -26725, -26721, -26717,
    -26711, -26707, -26702, -26698, -26694, -26690, -26684, -26679, -26675, -26671, -26665, -26660, -26656, -26651, -26647, -26643, -26637, -26632, -26627, -26623, -26618, -26612, -26608, -26603,
    -26598, -26593, -26588, -26583, -26578, -26573, -26568, -26563, -26558, -26552, -26548, -26543, -26538, -26532, -26526, -26521, -26516, -26511, -26505, -26500, -26495, -26490, -26484, -26479,
    -26473, -26468, -26463, -26457, -26451, -26445, -26439, -26435, -26430, -26424, -26418, -26412, -26406, -26400, -26394, -26390, -26384, -26378, -26371, -26365, -26359, -26353, -26347, -26341,
    -26336, -26330, -26324, -26318, -26311, -26305, -26299, -26293, -26286, -26280, -26273, -26267, -26261, -26254, -26248, -26241, -26235, -26228, -26222, -26215, -26209, -26202, -26196, -26189,
    -26182, -26176, -26169, -26162, -26156, -26149, -26142, -26136, -26129, -26122, -26115, -26107, -26099, -26092, -26086, -26079, -26072, -26064, -26056, -26049, -26042, -26035, -26028, -26020,
    -26012, -26004, -25997, -25988, -25981, -25974, -25967, -25958, -25950, -25943, -25935, -25926, -25919, -25911, -25902, -25895, -25886, -25878, -25870, -25862, -25853, -25846, -25837, -25829,
    -25821, -25812, -25803, -25794, -25785, -25777, -25769, -25760, -25751, -25741, -25734, -25725, -25716, -25706, -25697, -25687, -25678, -25668, -25659, -25649, -25640, -25632, -25623, -25613,
    -25604, -25593, -25582, -25572, -25563, -25553, -25543, -25533, -25523, -25514, -25504, -25494, -25482, -25471, -25461, -25451, -25441, -25430, -25419, -25409, -25398, -25387, -25376, -25365,
    -25353, -25343, -25331, -25320, -25309, -25297, -25286, -25274, -25263, -25252, -25239, -25227, -25216, -25204, -25192, -25179, -25167, -25155, -25143, -25131, -25118, -25105, -25092, -25080,
    -25067, -25054, -25041, -25028, -25015, -25000, -24986, -24973, -24960, -24947, -24933, -24918, -24905, -24891, -24877, -24862, -24848, -24833, -24819, -24804, -24790, -24775, -24760, -24745,
    -24730, -24714, -24698, -24682, -24668, -24652, -24636, -24620, -24604, -24587, -24571, -24554, -24536, -24520, -24503, -24487, -24470, -24451, -24435, -24416, -24399, -24380, -24363, -24344,
    -24327, -24308, -24289, -24270, -24252, -24233, -24214, -24194, -24175, -24155, -24135, -24115, -24094, -24074, -24053, -24032, -24011, -23990, -23969, -23947, -23925, -23902, -23881, -23859,
    -23836, -23813, -23790, -23767, -23742, -23718, -23695, -23672, -23646, -23622, -23596, -23571, -23546, -23520, -23494, -23468, -23441, -23415, -23388, -23359, -23332, -23303, -23275, -23247,
    -23219, -23189, -23159, -23129, -23099, -23067, -23037, -23007, -22975, -22942, -22909, -22876, -22842, -22809, -22775, -22740, -22706, -22669, -22633, -22598, -22562, -22525, -22485, -22446,
    -22407, -22367, -22327, -22288, -22248, -22204, -22161, -22117, -22074, -22030, -21988, -21941, -21892, -21845, -21797, -21749, -21700, -21650, -21597, -21544, -21492, -21437, -21385, -21329,
    -21272, -21212, -21153, -21094, -21033, -20971, -20908, -20840, -20773, -20706, -20638, -20571, -20498, -20421, -20345, -20269, -20191, -20115, -20031, -19943, -19856, -19768, -19681, -19590,
    -19492, -19391, -19290, -19188, -19086, -18979, -18862, -18744, -18625, -18506, -18386, -18254, -18114, -17972, -17831, -17690, -17545, -17376, -17207, -17039, -16868, -16697, -16505, -16298,
    -16094, -15888, -15681, -15457, -15210, -14960, -14710, -14458, -14195, -13898, -13597, -13296, -12994, -12682, -12336, -11982, -11626, -11270, -10910, -10512, -10111, -9709, -9306, -8897,
    -8461, -8023, -7584, -7143, -6695, -6235, -5770, -5306, -4838, -4365, -3886, -3406, -2923, -2439, -1950, -1460, -969, -474, 21, 516, 1013, 1511, 2012, 2509,
    3006, 3506, 4006, 4503, 4995, 5487, 5981, 6475, 6955, 7430, 7908, 8387, 8848, 9295, 9744, 10193, 10628, 11033, 11439, 11846, 12246, 12598, 12951, 13305,
    13654, 13952, 14247, 14543, 14834, 15075, 15310, 15546, 15772, 15941, 16104, 16268, 16419, 16456, 16495, 16535, 16523, 16374, 16223, 16071, 15874, 15627, 15379, 15129,
    14847, 14552, 14255, 13953, 13614, 13271, 12926, 12563, 12173, 11781, 11388, 10961, 10525, 10087, 9639, 9167, 8693, 8216, 7721, 7217, 6712, 6198, 5674, 5148,
    4619, 4081, 3538, 2995, 2445, 1893, 1337, 780, 218, -345, -909, -1475, -2044, -2613, -3180, -3750, -4323, -4888, -5457, -6025, -6586, -7143, -7703, -8251,
    -8790, -9331, -9856, -10366, -10879, -11371, -11841, -12315, -12761, -13188, -13617, -14011, -14390, -14771, -15112, -15448, -15782, -16076, -16369, -16657, -16915, -17173, -17419, -17647,
    -17874, -18086, -18288, -18490, -18674, -18854, -19029, -19190, -19352, -19504, -19647, -19791, -19919, -20047, -20165, -20272, -20379, -20459, -20534, -20578, -20562, -20546, -20404, -20233,
    -20045, -19821, -19595, -19338, -19078, -18794, -18487, -18171, -17806, -17439, -17013, -16571, -16083, -15542, -14979, -14320, -13655, -12881, -12087, -11212, -10293, -9331, -8313, -7277,
    -6192, -5098, -3976, -2846, -1699, -546, 612, 1774, 2934, 4095, 5243, 6383, 7500, 8596, 9654, 10669, 11632, 12533, 13377, 14146, 14854, 15495, 16077, 16604,
    17072, 17497, 17852, 18167, 18300, 18369, 18087, 17739, 17304, 16848, 16326, 15768, 15144, 14458, 13715, 12882, 12007, 11025, 10013, 8918, 7790, 6618, 5412, 4184,
    2933, 1671, 395, -887, -2173, -3458, -4742, -6014, -7262, -8496, -9673, -10804, -11889, -12867, -13790, -14633, -15377, -16071, -16686, -17237, -17751, -18206, -18619, -19004,
    -19348, -19655, -19932, -20152, -20082, -19865, -19511, -19107, -18667, -18187, -17638, -17013, -16314, -15534, -14601, -13552, -12386, -11086, -9642, -8105, -6497, -4829, -3114, -1374,
    383, 2148, 3915, 5665, 7381, 9043, 10625, 12100, 13412, 14573, 15595, 16489, 17269, 17951, 18542, 19059, 19490, 19466, 19036, 18507, 17896, 17197, 16385, 15439,
    14335, 13053, 11583, 9937, 8145, 6234, 4255, 2216, 156, -1915, -3944, -5935, -7843, -9650, -11309, -12797, -14099, -15222, -16187, -17013, -17727, -18346, -18891, -19365,
    -19492, -19220, -18739, -18194, -17578, -16875, -16061, -15136, -14090, -12915, -11601, -10141, -8602, -6997, -5347, -3670, -1984, -302, 1369, 3026, 4649, 6239, 7790, 9248,
    10626, 11918, 13076, 14101, 15032, 15851, 16552, 17186, 17757, 18246, 18697, 19110, 19473, 19811, 20116, 20126, 20031, 19794, 19521, 19229, 18896, 18539, 18162, 17729,
    17275, 16771, 16219, 15628, 14952, 14247, 13444, 12596, 11688, 10706, 9697, 8625, 7544, 6415, 5286, 4145, 2999, 1849, 706, -431, -1564, -2693, -3797, -4894,
    -5967, -7031, -8043, -9044, -9985, -10908, -11746, -12567, -13295, -14010, -14627, -15231, -15750, -16262, -16700, -17128, -17505, -17864, -18122, -18322, -18351, -18187, -17985, -17676,
    -17365, -16974, -16583, -16121, -15640, -15109, -14530, -13931, -13237, -12546, -11768, -10976, -10140, -9255, -8370, -7437, -6505, -5552, -4586, -3624, -2653, -1688, -719, 249,
    1211, 2163, 3109, 4046, 4972, 5895, 6781, 7661, 8521, 9339, 10153, 10913, 11634, 12348, 12979, 13593, 14191, 14697, 15198, 15673, 16086, 16495, 16871, 17207,
    17540, 17842, 18120, 18398, 18645, 18879, 19111, 19320, 19518, 19716, 19895, 20064, 20231, 20357, 20456, 20555, 20593, 20572, 20549, 20511, 20440, 20371, 20299, 20209,
    20118, 20027, 19925, 19819, 19716, 19605, 19487, 19369, 19248, 19117, 18987, 18858, 18713, 18566, 18421, 18270, 18106, 17944, 17783, 17601, 17418, 17236, 17046, 16839,
    16633, 16428, 16201, 15966, 15732, 15495, 15232, 14967, 14701, 14429, 14126, 13825, 13524, 13209, 12873, 12539, 12206, 11851, 11482, 11115, 10748, 10365, 9972, 9580,
    9190, 8784, 8373, 7961, 7553, 7137, 6715, 6297, 5880, 5459, 5033, 4608, 4186, 3763, 3339, 2917, 2497, 2078, 1656, 1235, 817, 399, -16, -429,
    -842, -1252, -1660, -2067, -2474, -2877, -3279, -3677, -4072, -4463, -4855, -5243, -5624, -6004, -6385, -6761, -7131, -7492, -7852, -8211, -8567, -8912, -9249, -9585,
    -9918, -10250, -10562, -10868, -11172, -11475, -11777, -12054, -12325, -12594, -12864, -13133, -13373, -13607, -13842, -14076, -14308, -14517, -14719, -14919, -15119, -15319, -15495, -15659,
    -15819, -15979, -16138, -16268, -16332, -16394, -16457, -16520, -16580, -16526, -16460, -16394, -16329, -16264, -16167, -16032, -15898, -15763, -15628, -15493, -15321, -15140, -14959, -14779,
    -14599, -14410, -14193, -13971, -13750, -13530, -13311, -13077, -12816, -12556, -12294, -12036, -11778, -11504, -11209, -10915, -10622, -10330, -10038, -9733, -9413, -9093, -8774, -8455,
    -8139, -7815, -7480, -7144, -6810, -6476, -6142, -5808, -5466, -5122, -4778, -4436, -4096, -3755, -3412, -3068, -2723, -2379, -2037, -1695, -1354, -1011, -668, -327,
    13, 354, 693, 1030, 1368, 1703, 2039, 2373, 2706, 3039, 3369, 3696, 4023, 4349, 4673, 4998, 5320, 5637, 5951, 6264, 6575, 6887, 7196, 7505,
    7803, 8096, 8389, 8681, 8972, 9263, 9550, 9825, 10089, 10353, 10618, 10879, 11142, 11404, 11653, 11884, 12114, 12343, 12573, 12800, 13028, 13250, 13452, 13645,
    13838, 14029, 14220, 14412, 14603, 14781, 14943, 15102, 15261, 15419, 15579, 15737, 15892, 16036, 16167, 16297, 16428, 16558, 16687, 16816, 16942, 17060, 17168, 17276,
    17383, 17491, 17598, 17705, 17811, 17907, 17998, 18088, 18177, 18266, 18356, 18445, 18535, 18617, 18694, 18771, 18847, 18922, 18999, 19075, 19149, 19222, 19290, 19354,
    19420, 19485, 19550, 19615, 19678, 19743, 19803, 19862, 19918, 19974, 20030, 20087, 20143, 20199, 20253, 20305, 20355, 20404, 20453, 20503, 20552, 20600, 20649, 20699,
    20744, 20786, 20829, 20873, 20917, 20961, 21004, 21048, 21091, 21130, 21169, 21209, 21248, 21286, 21323, 21362, 21401, 21440, 21476, 21511, 21546, 21580, 21615, 21649,
    21685, 21720, 21754, 21788, 21820, 21851, 21882, 21914, 21944, 21976, 22007, 22039, 22070, 22099, 22127, 22157, 22185, 22213, 22242, 22270, 22299, 22326, 22355, 22382,
    22407, 22433, 22460, 22485, 22512, 22538, 22563, 22588, 22615, 22638, 22663, 22687, 22710, 22735, 22758, 22782, 22806, 22829, 22853, 22875, 22897, 22919, 22942, 22963,
    22985, 23006, 23027, 23049, 23072, 23093, 23113, 23134, 23154, 23175, 23194, 23213, 23233, 23254, 23274, 23294, 23314, 23333, 23351, 23369, 23388, 23406, 23425, 23445,
    23463, 23481, 23499, 23517, 23535, 23552, 23569, 23587, 23605, 23621, 23638, 23656, 23672, 23689, 23706, 23722, 23738, 23755, 23770, 23786, 23802, 23819, 23836, 23852,
    23868, 23883, 23897, 23913, 23929, 23944, 23958, 23974, 23988, 24003, 24018, 24033, 24047, 24062, 24077, 24090, 24104, 24118, 24132, 24146, 24161, 24175, 24189, 24203,
    24216, 24230, 24244, 24256, 24268, 24282, 24296, 24308, 24320, 24334, 24347, 24361, 24374, 24387, 24398, 24410, 24423, 24436, 24448, 24460, 24471, 24484, 24497, 24509,
    24520, 24532, 24543, 24555, 24567, 24578, 24590, 24601, 24613, 24625, 24638, 24649, 24661, 24672, 24682, 24693, 24704, 24715, 24726, 24736, 24747, 24758, 24769, 24779,
    24790, 24801, 24812, 24823, 24833, 24843, 24854, 24864, 24874, 24883, 24894, 24905, 24914, 24925, 24936, 24945, 24955, 24964, 24974, 24983, 24993, 25002, 25012, 25021,
    25031, 25042, 25052, 25061, 25070, 25080, 25089, 25099, 25108, 25116, 25124, 25133, 25143, 25152, 25161, 25170, 25180, 25189, 25198, 25206, 25214, 25223, 25232, 25241,
    25249, 25257, 25266, 25275, 25285, 25292, 25300, 25309, 25318, 25325, 25334, 25343, 25350, 25359, 25367, 25375, 25383, 25391, 25398, 25407, 25416, 25423, 25431, 25440,
    25448, 25455, 25463, 25470, 25478, 25485, 25493, 25501, 25510, 25517, 25524, 25532, 25539, 25547, 25554, 25561, 25569, 25576, 25583, 25591, 25598, 25605, 25612, 25620,
    25627, 25634, 25641, 25648, 25656, 25663, 25670, 25677, 25684, 25692, 25699, 25706, 25712, 25718, 25725, 25732, 25739, 25746, 25753, 25760, 25767, 25774, 25779, 25786,
    25793, 25800, 25807, 25813, 25819, 25826, 25832, 25838, 25844, 25851, 25858, 25865, 25871, 25877, 25883, 25890, 25896, 25902, 25908, 25915, 25921, 25927, 25933, 25940,
    25946, 25952, 25958, 25965, 25971, 25976, 25982, 25987, 25994, 26000, 26006, 26012, 26017, 26023, 26029, 26036, 26041, 26047, 26052, 26058, 26063, 26069, 26075, 26082,
    26087, 26093, 26098, 26103, 26109, 26114, 26120, 26125, 26131, 26137, 26143, 26149, 26154, 26159, 26165, 26170, 26175, 26181, 26186, 26191, 26196, 26202, 26207, 26212,
    26217, 26223, 26228, 26233, 26238, 26244, 26249, 26254, 26259, 26264, 26269, 26275, 26280, 26285, 26290, 26295, 26300, 26305, 26311, 26316, 26321, 26326, 26330, 26334,
    26339, 26344, 26349, 26354, 26359, 26364, 26369, 26374, 26379, 26383, 26387, 26392, 26397, 26402, 26407, 26412, 26417, 26422, 26426, 26430, 26434, 26439, 26444, 26449,
    26454, 26458, 26462, 26466, 26471, 26476, 26481, 26485, 26489, 26493, 26498, 26503, 26508, 26513, 26517, 26521, 26525, 26530, 26534, 26538, 26542, 26546, 26551, 26556,
    26561, 26565, 26569, 26573, 26577, 26582, 26586, 26590, 26594, 26599, 26603, 26607, 26611, 26615, 26618, 26622, 26627, 26631, 26635, 26639, 26643, 26648, 26652, 26656,
    26660, 26664, 26668, 26673, 26676, 26680, 26684, 26687, 26691, 26696, 26700, 26704, 26708, 26711, 26715, 26718, 26723, 26727, 26731, 26735, 26738, 26742, 26746, 26750,
    26754, 26758, 26762, 26765, 26769, 26773, 26776, 26780, 26785, 26789, 26792, 26796, 26799, 26803, 26806, 26810, 26813, 26817, 26820, 26824, 26828, 26832, 26836, 26839,
    26843, 26846, 26850, 26853, 26856, 26860, 26863, 26867, 26870, 26873, 26877, 26881, 26885, 26889, 26892, 26896, 26899, 26903, 26906, 26909, 26913, 26916, 26919, 26922,
    26926, 26929, 26932, 26936, 26939, 26942, 26946, 26949, 26952, 26955, 26959, 26962, 26965, 26968, 26972, 26975, 26978, 26981, 26985, 26988, 26991, 26994, 26998, 27001,
    27004, 27007, 27010, 27014, 27017, 27020, 27023, 27026, 27029, 27033, 27036, 27039, 27042, 27045, 27048, 27051, 27055, 27058, 27061, 27064, 27067, 27070, 27073, 27076,
    27080, 27083, 27086, 27089, 27092, 27095, 27098, 27101, 27104, 27107, 27110, 27112, 27114, 27117, 27120, 27123, 27126, 27129, 27132, 27135, 27138, 27141, 27144, 27147,
    27150, 27153, 27155, 27157, 27160, 27163, 27166, 27169, 27172, 27175, 27178, 27181, 27184, 27187, 27190, 27193, 27195, 27197, 27199, 27202, 27205, 27208, 27211, 27214,
    27217, 27220, 27223, 27225, 27228, 27230, 27232, 27235, 27238, 27241, 27243, 27246, 27249, 27252, 27255, 27258, 27260, 27262, 27264, 27267, 27270, 27272, 27275, 27278,
    27281, 27283, 27285, 27287, 27290, 27293, 27295, 27298, 27301, 27304, 27306, 27309, 27311, 27313, 27315, 27318, 27321, 27324, 27326, 27329, 27332, 27334, 27336, 27338,
    27341, 27343, 27346, 27348, 27350, 27352, 27355, 27357, 27360, 27363, 27365, 27368, 27371, 27373, 27375, 27377, 27379, 27382, 27384, 27387, 27389, 27391, 27393, 27395,
    27398, 27401, 27403, 27405, 27407, 27409, 27412, 27414, 27417, 27419, 27421, 27423, 27425, 27428, 27430, 27432, 27434, 27436, 27438, 27441, 27443, 27446, 27448, 27450,
    27452, 27454, 27456, 27459, 27461, 27464, 27466, 27467, 27469, 27472, 27474, 27477, 27479, 27481, 27483, 27485, 27487, 27490, 27492, 27494, 27496, 27498, 27500, 27502,
    27505, 27507, 27510, 27511, 27513, 27515, 27517, 27519, 27521, 27522, 27525, 27527, 27530, 27532, 27534, 27535, 27537, 27540, 27542, 27544, 27547, 27548, 27550, 27552,
    27554, 27557, 27559, 27561, 27563, 27565, 27567, 27569, 27570, 27572, 27574, 27576, 27578, 27581, 27583, 27585, 27587, 27588, 27590, 27592, 27594, 27595, 27597, 27599,
    27602, 27604, 27606, 27608, 27610, 27611, 27613, 27615, 27617, 27618, 27620, 27623, 27625, 27627, 27629, 27631, 27632, 27634, 27636, 27637, 27639, 27641, 27643, 27645,
    27648, 27650, 27651, 27653, 27655, 27656, 27658, 27660, 27661, 27663, 27665, 27666, 27668, 27670, 27672, 27674, 27676, 27679, 27680, 27682, 27683, 27685, 27687, 27688,
    27690, 27692, 27693, 27695, 27697, 27698, 27700, 27702, 27705, 27707, 27708, 27710, 27712, 27713, 27715, 27716, 27718, 27720, 27721, 27723, 27724, 27726, 27728, 27730,
    27732, 27734, 27736, 27738, 27739, 27741, 27742, 27744, 27745, 27747, 27749, 27750, 27752, 27753, 27755, 27756, 27758, 27759, 27761, 27763, 27765, 27767, 27769, 27771,
    27772, 27774, 27775, 27777, 27778, 27780, 27782, 27783, 27785, 27786, 27788, 27789, 27791, 27792, 27794, 27795, 27797, 27798, 27800, 27801, 27803, 27804, 27806, 27808,
    27810, 27812, 27814, 27815, 27817, 27818, 27820, 27821, 27823, 27824, 27826, 27827, 27828, 27830, 27831, 27833, 27834, 27836, 27837, 27839, 27840, 27842, 27843, 27844,
    27846, 27847, 27849, 27850, 27852, 27853, 27854, 27856, 27857, 27859, 27860, 27862, 27863, 27864, 27866, 27868, 27870, 27872, 27874, 27875, 27876, 27878, 27879, 27881,
    27882, 27883, 27885, 27886, 27888, 27889, 27890, 27892, 27893, 27895, 27896, 27897, 27899, 27900, 27901, 27903, 27904, 27906, 27907, 27908, 27910, 27911, 27912, 27914,
    27915, 27916, 27918, 27919, 27921, 27922, 27923, 27925, 27926, 27927, 27929, 27930, 27931, 27933, 27934, 27935, 27937, 27938, 27939, 27941, 27942, 27943, 27945, 27946,
    27947, 27949, 27950, 27951, 27952, 27954, 27955, 27956, 27958, 27959, 27960, 27962, 27963, 27964, 27966, 27967, 27968, 27969, 27971, 27972, 27973, 27975, 27976, 27977,
    27978, 27980, 27981, 27982, 27983, 27985, 27986, 27987, 27989, 27990, 27991, 27992, 27994, 27995, 27996, 27997, 27999, 28000, 28001, 28002, 28004, 28005, 28006, 28007,
    28009, 28010, 28011, 28012, 28014, 28015, 28016, 28017, 28019, 28020, 28021, 28022, 28023, 28025, 28026, 28027, 28028, 28030, 28031, 28032, 28033, 28034, 28036, 28037,
    28038, 28039, 28040, 28042, 28043, 28044, 28045, 28046, 28048, 28049, 28050, 28051, 28052, 28054, 28055, 28056, 28057, 28058, 28060, 28061, 28062, 28063, 28064, 28065,
    28066, 28067, 28068, 28069, 28069, 28070, 28071, 28073, 28074, 28075, 28076, 28077, 28078, 28080, 28081, 28082, 28083, 28084, 28085, 28086, 28088, 28089, 28090, 28091,
    28092, 28093, 28094, 28096, 28097, 28098, 28099, 28100, 28101, 28102, 28104, 28105, 28106, 28107, 28108, 28109, 28110, 28111, 28113, 28114, 28115, 28116, 28117, 28118,
    28119, 28120, 28121, 28123, 28123, 28124, 28125, 28126, 28126, 28127, 28128, 28129, 28130, 28131, 28132, 28134, 28135, 28136, 28137, 28138, 28139, 28140, 28141, 28142,
    28143, 28144, 28146, 28147, 28148, 28149, 28150, 28151, 28152, 28153, 28154, 28155, 28156, 28157, 28158, 28159, 28160, 28161, 28162, 28162, 28163, 28164, 28165, 28166,
    28167, 28168, 28169, 28170, 28171, 28172, 28173, 28174, 28175, 28176, 28177, 28178, 28179, 28180, 28181, 28182, 28183, 28184, 28185, 28187, 28188, 28189, 28190, 28191,
    28191, 28192, 28193, 28193, 28194, 28195, 28196, 28197, 28198, 28199, 28200, 28201, 28202, 28203, 28204, 28205, 28206, 28207, 28208, 28209, 28210, 28211, 28212, 28213,
    28214, 28215, 28216, 28217, 28218, 28219, 28220, 28221, 28222, 28222, 28223, 28224, 28224, 28225, 28226, 28226, 28227, 28228, 28229, 28230, 28231, 28232, 28233, 28234,
    28235, 28236, 28237, 28238, 28239, 28240, 28241, 28242, 28243, 28244, 28245, 28246, 28246, 28247, 28248, 28248, 28249, 28250, 28250, 28251, 28252, 28253, 28254, 28255,
    28256, 28257, 28258, 28259, 28260, 28261, 28262, 28263, 28264, 28264, 28265, 28266, 28267, 28268, 28269, 28270, 28271, 28272, 28273, 28274, 28275, 28276, 28277, 28277,
    28278, 28278, 28279, 28280, 28280, 28281, 28282, 28283, 28284, 28285, 28285, 28286, 28287, 28288, 28289, 28290, 28291, 28292, 28293, 28294, 28294, 28295, 28296, 28296,
    28297, 28297, 28298, 28299, 28300, 28300, 28301, 28302, 28303, 28304, 28305, 28306, 28307, 28308, 28308, 28309, 28310, 28311, 28312, 28313, 28314, 28315, 28316, 28316,
    28317, 28318, 28319, 28319, 28320, 28321, 28321, 28322, 28322, 28323, 28324, 28325, 28326, 28326, 28327, 28328, 28329, 28330, 28331, 28332, 28332, 28333, 28334, 28335,
    28336, 28337, 28337, 28338, 28338, 28339, 28339, 28340, 28341, 28341, 28342, 28343, 28344, 28345, 28346, 28346, 28347, 28348, 28349, 28350, 28351, 28352, 28352, 28353,
    28354, 28354, 28355, 28356, 28356, 28357, 28357, 28358, 28358, 28359, 28360, 28361, 28362, 28363, 28363, 28364, 28365, 28366, 28367, 28368, 28368, 28369, 28370, 28371,
    28372, 28372, 28373, 28373, 28374, 28374, 28375, 28375, 28376, 28377, 28378, 28378, 28379, 28380, 28381, 28382, 28382, 28383, 28384, 28385, 28386, 28386, 28387, 28388,
    28389, 28389, 28390, 28390, 28391, 28391, 28392, 28393, 28393, 28394, 28395, 28395, 28396, 28397, 28398, 28398, 28399, 28400, 28401, 28402, 28402, 28403, 28404, 28405,
    28406, 28406, 28407, 28407, 28408, 28408, 28409, 28409, 28410, 28410, 28411, 28412, 28413, 28413, 28414, 28415, 28416, 28416, 28417, 28418, 28418, 28419, 28419, 28420,
    28420, 28421, 28421, 28422, 28423, 28423, 28424, 28425, 28426, 28426, 28427, 28428, 28429, 28429, 28430, 28431, 28432,
};

// Warps xmod helpers, de warps/dsp/modulator.cc.
inline float warpsSoftLimit(float x) noexcept
{
    return x * (27.0f + x * x) / (27.0f + 9.0f * x * x);
}

inline float warpsDiode(float x) noexcept
{
    // Julian Parker, "A simple Digital model of the diode-based ring-modulator".
    const float sign = x > 0.0f ? 1.0f : -1.0f;
    float deadZone = std::fabs(x) - 0.667f;
    deadZone += std::fabs(deadZone);
    deadZone *= deadZone;
    return 0.04324765822726063f * deadZone * sign;
}

inline int warpsClip16(float value) noexcept
{
    const int v = static_cast<int>(value * 32768.0f);
    return v < -32768 ? -32768 : (v > 32767 ? 32767 : v);
}

} // namespace

// ------------------------------------------------------------------ mi_warps ---

void MiWarpsModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MiWarpsModule::reset() noexcept
{
    sampleRate_ = sampleRate_ > 1000.0 ? sampleRate_ : 48000.0;
}

void MiWarpsModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_warps_algorithm: algorithm_ = std::clamp(value, 0.0f, 4.0f); break;
        case spec::ParamId::mi_warps_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_warps_level_1: level1_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_warps_level_2: level2_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiWarpsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 2, channels);

    const float t = std::clamp((timbre_ + readInput(inputs, 3, 0, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
    const float gain1 = level1_ * (1.0f / 100.0f);
    const float gain2 = level2_ * (1.0f / 100.0f);
    const float position = std::clamp(algorithm_ + readInput(inputs, 2, 0, 0) * 5.0f, 0.0f, 4.0f);
    const int a0 = static_cast<int>(position);
    const int a1 = std::min(a0 + 1, 4);
    const float frac = position - static_cast<float>(a0);

    // Warps ordena sus algoritmos asi: XFADE, FOLD, anillo analogico, anillo
    // digital y XOR; `algorithm` 0..4 los selecciona y su CV los funde.
    const auto skewed = [&](int index) noexcept {
        // parameters.h: cada algoritmo lleva su propio skew del parametro.
        const float skew = static_cast<float>(index) * 0.125f;
        return t * (1.0f + skew * (t - 1.0f));
    };

    const auto algorithm = [&](int index, float x, float y) noexcept {
        // En Warps la entrada izquierda es la portadora y la derecha el modulador.
        const float p = skewed(index);
        switch (index)
        {
            case 0: // XFADE: lut_xfade_in/out, curva de potencia constante.
            {
                const float fade = std::clamp(1.04f * p - 0.02f, 0.0f, 1.0f) * 1.5707963f;
                return y * std::sin(fade) * 0.70710678f + x * std::cos(fade) * 0.70710678f;
            }
            case 1: // FOLD: suma con producto y la curva bipolar de Warps.
            {
                float sum = x + y + x * y * 0.25f;
                sum *= 0.02f + p;
                const float tableIndex = std::clamp(sum * 892.37469f + 2048.0f, 0.0f, 4095.0f);
                const int i = static_cast<int>(tableIndex);
                const float frac = tableIndex - static_cast<float>(i);
                const float a = static_cast<float>(kWarpsFold[i]) * (1.0f / 32768.0f);
                const float b = static_cast<float>(kWarpsFold[i + 1]) * (1.0f / 32768.0f);
                return a + (b - a) * frac;
            }
            case 2: // ANALOG RING MODULATION: diodo de Parker y recorte suave.
            {
                const float carrier = x * 2.0f;
                float ring = warpsDiode(y + carrier) + warpsDiode(y - carrier);
                ring *= 4.0f + p * 24.0f;
                return warpsSoftLimit(ring);
            }
            case 3: // DIGITAL RING MODULATION.
            {
                const float ring = 4.0f * x * y * (1.0f + p * 8.0f);
                return ring / (1.0f + std::fabs(ring));
            }
            default: // XOR de bits sobre las muestras de 16 bits.
            {
                const float bits = static_cast<float>(warpsClip16(y) ^ warpsClip16(x))
                    * (1.0f / 32768.0f);
                const float sum = (x + y) * 0.7f;
                return sum + (bits - sum) * p;
            }
        }
    };

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float x = readInput(inputs, 0, voice, i) * gain1;
            const float y = readInput(inputs, 1, voice, i) * gain2;
            const float out0 = algorithm(a0, x, y);
            const float out1 = algorithm(a1, x, y);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(out0 + (out1 - out0) * frac);
            outputs[1].data[voice][i] = PortBus::sanitizeSample((x + y) * 0.5f);
        }
    }
}

// ---------------------------------------------------------------- mi_ripples ---

void MiRipplesModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MiRipplesModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void MiRipplesModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_ripples_cutoff: cutoff_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_ripples_resonance: resonance_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_ripples_drive: drive_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiRipplesModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 3, channels);

    const double sr = sampleRate_;
    const float cutoffN = cutoff_ * (1.0f / 127.0f);
    const float resN = resonance_ * (1.0f / 127.0f);
    const float driveN = drive_ * (1.0f / 127.0f);
    const double oversampled = sr * 2.0;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const double cv = static_cast<double>(readInput(inputs, 1, voice, 0))
            + static_cast<double>(readInput(inputs, 2, voice, 0));
        const double fc = std::clamp(20.0 * std::pow(2.0, static_cast<double>(cutoffN) * 9.0) * std::exp2(cv),
                                     15.0, sr * 0.45);
        const float g = static_cast<float>(1.0 - std::exp(-kTwoPi * fc / oversampled));
        const float k = std::clamp(resN * 3.7f + readInput(inputs, 3, voice, 0) * 3.7f, 0.0f, 3.9f);
        const float driveGain = 1.0f + driveN * 6.0f;
        const float trim = 1.0f / (1.0f + k * 0.18f);

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float in = readInput(inputs, 0, voice, i) * driveGain;
            for (int os = 0; os < 2; ++os)
            {
                const float u = std::tanh(in - k * st.y4);
                st.y1 += g * (u - st.y1);
                st.y2 += g * (st.y1 - st.y2);
                st.y3 += g * (st.y2 - st.y3);
                st.y4 += g * (st.y3 - st.y4);
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(st.y4 * trim);
            outputs[1].data[voice][i] = PortBus::sanitizeSample(st.y2 * trim);
            outputs[2].data[voice][i] = PortBus::sanitizeSample((st.y2 - st.y4) * 1.5f * trim);
        }
    }
}

namespace {

using namespace grids;

// avrlib U8Mix: (a * (255 - balance) + b * balance) >> 8.
inline std::uint8_t gridsMix(std::uint8_t a, std::uint8_t b, std::uint8_t balance) noexcept
{
    const int mixed = static_cast<int>(a) * (255 - static_cast<int>(balance))
        + static_cast<int>(b) * static_cast<int>(balance);
    return static_cast<std::uint8_t>(mixed >> 8);
}

// grids/pattern_generator.cc ReadDrumMap: bilinear blend of the four nodes.
inline std::uint8_t gridsReadDrumMap(std::uint8_t step, std::uint8_t instrument,
                                     std::uint8_t x, std::uint8_t y) noexcept
{
    const std::uint8_t i = x >> 6;
    const std::uint8_t j = y >> 6;
    const std::uint8_t* a = kGridsDrumMap[i][j];
    const std::uint8_t* b = kGridsDrumMap[i + 1][j];
    const std::uint8_t* c = kGridsDrumMap[i][j + 1];
    const std::uint8_t* d = kGridsDrumMap[i + 1][j + 1];
    const std::uint8_t offset = static_cast<std::uint8_t>(instrument * 32u + step);
    const std::uint8_t xf = static_cast<std::uint8_t>((x << 2) & 0xFF);
    const std::uint8_t yf = static_cast<std::uint8_t>((y << 2) & 0xFF);
    return gridsMix(gridsMix(a[offset], b[offset], xf),
                    gridsMix(c[offset], d[offset], xf), yf);
}

} // namespace

// ------------------------------------------------------------------ mi_grids ---

void MiGridsModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MiGridsModule::reset() noexcept
{
    pulse_.fill(0);
    perturb_.fill(0);
    phase_ = 1.0; // the first internal tick lands on step 0
    step_ = kSteps - 1u;
    rng_ = 0x5EED1234u;
    accent_ = 0.0f;
    prevClock_ = 0.0f;
    prevReset_ = 0.0f;
    externalClock_ = false; // manda el interno hasta que llegue un flanco externo
}

void MiGridsModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::mi_grids_x: x_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_grids_y: y_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_grids_chaos: chaos_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_grids_dens_1: density_[0] = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_grids_dens_2: density_[1] = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::mi_grids_dens_3: density_[2] = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void MiGridsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    setOutputChannels(outputs, 4, 1);

    const double sr = sampleRate_;
    const double ticksPerSecond = (ctx.bpm > 1.0 ? ctx.bpm : 120.0) / 60.0 * 8.0;
    const std::uint32_t gateSamples = static_cast<std::uint32_t>(0.003 * sr);
    // Grids works with 8-bit knobs; this module exposes 0..127.
    const auto to8 = [](float value) noexcept {
        return static_cast<std::uint8_t>(std::clamp(value * (255.0f / 127.0f), 0.0f, 255.0f));
    };
    const std::uint8_t gridX = to8(x_);
    const std::uint8_t gridY = to8(y_);
    const std::uint8_t randomness = static_cast<std::uint8_t>(to8(chaos_) >> 2);
    const std::uint8_t density[kTracks] = { to8(density_[0]), to8(density_[1]), to8(density_[2]) };

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float clock = readInput(inputs, 0, 0, i);
        const float reset = readInput(inputs, 1, 0, i);
        if (reset > 0.5f && prevReset_ <= 0.5f)
        {
            // Reset transparente, como el firmware actual: fija el paso sin
            // disparar y reinicia la fase para que el compas vuelva a empezar
            // en el siguiente pulso (clock.Reset() en grids.cc).
            step_ = kSteps - 1u;
            pulse_.fill(0);
            accent_ = 0.0f;
            phase_ = 0.0;
        }
        prevReset_ = reset;

        // Como en grids.cc, reloj externo y reloj interno son excluyentes: en
        // cuanto llega un flanco manda el externo (si deja de llegar, la
        // secuencia se queda quieta, igual que Grids en modo reloj externo).
        bool tick = false;
        if (clock > 0.5f && prevClock_ <= 0.5f)
        {
            tick = true;
            externalClock_ = true;
        }
        prevClock_ = clock;
        if (!externalClock_)
        {
            phase_ += ticksPerSecond / sr;
            if (phase_ >= 1.0)
            {
                phase_ -= 1.0;
                tick = true;
            }
        }

        if (tick)
        {
            step_ = (step_ + 1u) % kSteps;
            accent_ = 0.0f;
            // Grids fixes one perturbation per track at the start of every bar.
            if (step_ == 0)
            {
                for (std::uint32_t track = 0; track < kTracks; ++track)
                    perturb_[track] = static_cast<std::uint8_t>(
                        ((nextWord(rng_) >> 24) * randomness) >> 8);
            }
            for (std::uint32_t track = 0; track < kTracks; ++track)
            {
                // ReadDrumMap: bilinear blend of the four surrounding nodes,
                // then the pattern's random perturbation and density threshold.
                int level = gridsReadDrumMap(static_cast<std::uint8_t>(step_),
                                             static_cast<std::uint8_t>(track), gridX, gridY);
                const int perturbation = perturb_[track];
                if (level < 255 - perturbation) level += perturbation;
                else level = 255;
                const int threshold = 255 - static_cast<int>(density[track]);
                if (level > threshold)
                {
                    pulse_[track] = gateSamples;
                    if (level > 192)
                        accent_ = std::max(accent_, static_cast<float>(level) * (1.0f / 255.0f));
                }
            }
        }

        outputs[0].data[0][i] = pulse_[0] > 0u ? 1.0f : 0.0f;
        outputs[1].data[0][i] = pulse_[1] > 0u ? 1.0f : 0.0f;
        outputs[2].data[0][i] = pulse_[2] > 0u ? 1.0f : 0.0f;
        outputs[3].data[0][i] = PortBus::sanitizeSample(accent_);
        for (std::uint32_t track = 0; track < kTracks; ++track)
            if (pulse_[track] > 0u) --pulse_[track];
    }
}

} // namespace abd::axmod::dsp
