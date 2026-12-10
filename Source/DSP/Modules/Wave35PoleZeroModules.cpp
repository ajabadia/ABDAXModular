#include "Modules/Wave35PoleZeroModules.h"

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

// La entrada de CV suma al coeficiente del mando y se limita al rango estable.
float coefficient(float knob, float cv) noexcept
{
    return std::clamp(knob + cv, -1.0f, 1.0f);
}

// Modo 0..2 redondeado: el mando llega como float y solo hay tres modos.
int modeValue(float value) noexcept
{
    return static_cast<int>(std::clamp(value, 0.0f, 2.0f) + 0.5f);
}

} // namespace

// -------------------------------------------------------------- Polo / cero ---

void PoleZeroModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void PoleZeroModule::reset() noexcept
{
    state_.fill(0.0f);
}

void PoleZeroModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::pole_zero_coef:
            coef_ = std::clamp(value, -1.0f, 1.0f);
            break;
        case spec::ParamId::pole_zero_mode:
        {
            const int next = modeValue(value);
            // La memoria solo vale para un modo: al cambiar, el estado anterior no significa nada.
            if (next != mode_) { mode_ = next; reset(); }
            break;
        }
        default:
            break;
    }
}

void PoleZeroModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float state = state_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float a = coefficient(coef_, readInput(inputs, 1, voice, i));
            const float x = readInput(inputs, 0, voice, i);
            float y = 0.0f;
            if (mode_ == 0)
            {
                // rpole~: y[n] = x[n] + a * y[n-1]
                y = x + a * state;
                state = y;
            }
            else if (mode_ == 1)
            {
                // rzero~: y[n] = x[n] - a * x[n-1]
                y = x - a * state;
                state = x;
            }
            else
            {
                // rzero_rev~: y[n] = x[n-1] - a * x[n]
                y = state - a * x;
                state = x;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(y);
        }
        state_[voice] = state;
    }
}

// ------------------------------------------------------ Polo / cero complejo ---

void PoleZeroCModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    (void)sampleRate;
    reset();
}

void PoleZeroCModule::reset() noexcept
{
    stateRe_.fill(0.0f);
    stateIm_.fill(0.0f);
}

void PoleZeroCModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::pole_zero_c_coef_re:
            coefRe_ = std::clamp(value, -1.0f, 1.0f);
            break;
        case spec::ParamId::pole_zero_c_coef_im:
            coefIm_ = std::clamp(value, -1.0f, 1.0f);
            break;
        case spec::ParamId::pole_zero_c_mode:
        {
            const int next = modeValue(value);
            if (next != mode_) { mode_ = next; reset(); }
            break;
        }
        default:
            break;
    }
}

void PoleZeroCModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 2, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        float sr = stateRe_[voice];
        float si = stateIm_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float ar = coefficient(coefRe_, readInput(inputs, 2, voice, i));
            const float ai = coefficient(coefIm_, readInput(inputs, 3, voice, i));
            const float xr = readInput(inputs, 0, voice, i);
            const float xi = readInput(inputs, 1, voice, i);
            float yr = 0.0f;
            float yi = 0.0f;
            if (mode_ == 0)
            {
                // cpole~: y[n] = x[n] + a * y[n-1], con a complejo.
                yr = xr + (ar * sr - ai * si);
                yi = xi + (ar * si + ai * sr);
                sr = yr;
                si = yi;
            }
            else if (mode_ == 1)
            {
                // czero~: y[n] = x[n] - a * x[n-1]
                yr = xr - (ar * sr - ai * si);
                yi = xi - (ar * si + ai * sr);
                sr = xr;
                si = xi;
            }
            else
            {
                // czero_rev~: y[n] = x[n-1] - a * x[n]
                yr = sr - (ar * xr - ai * xi);
                yi = si - (ar * xi + ai * xr);
                sr = xr;
                si = xi;
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(yr);
            outputs[1].data[voice][i] = PortBus::sanitizeSample(yi);
        }
        stateRe_[voice] = sr;
        stateIm_[voice] = si;
    }
}

} // namespace abd::axmod::dsp
