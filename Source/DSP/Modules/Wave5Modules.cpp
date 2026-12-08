#include "Modules/Wave5Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {

inline constexpr float kPi = 3.14159265358979323846f;
inline constexpr float kC4Hz = 261.6255653f;

inline float wrap01(float x) noexcept
{
    return x - std::floor(x);
}

inline float polyBlep(float t, float dt) noexcept
{
    if (dt <= 0.0f) return 0.0f;
    if (t < dt)
    {
        const float u = t / dt;
        return u + u - u * u - 1.0f;
    }
    if (t > 1.0f - dt)
    {
        const float u = (t - 1.0f) / dt;
        return u * u + u + u + 1.0f;
    }
    return 0.0f;
}

inline float finiteOrZero(float v) noexcept
{
    return std::isfinite(v) ? v : 0.0f;
}

inline float clampOut(float v) noexcept
{
    return std::clamp(finiteOrZero(v), -1.0f, 1.0f);
}

inline float onePoleCoeff(float hz, float sr) noexcept
{
    const float safeHz = std::clamp(hz, 1.0f, sr * 0.45f);
    return 1.0f - std::exp(-2.0f * kPi * safeHz / sr);
}

} // namespace

void SampleAndHoldModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void SampleAndHoldModule::reset() noexcept
{
    held_ = 0.0f;
    slewed_ = 0.0f;
    vactrol_ = 0.0f;
    prevTrig_ = false;
}

void SampleAndHoldModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::sample_and_hold_slew) slewSeconds_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::sample_and_hold_threshold) threshold_ = std::clamp(value, 0.0f, 1.0f);
}

void SampleAndHoldModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float vactrolDecay = std::exp(-1.0f / (0.25f * sr));
    const float slewCoef = (slewSeconds_ > 0.0001f) ? (1.0f - std::exp(-1.0f / (slewSeconds_ * sr))) : 0.0f;

    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float trig = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const bool trigHigh = trig > threshold_;

        if (trigHigh && !prevTrig_)
        {
            held_ = in;
            vactrol_ = 1.0f;
        }
        prevTrig_ = trigHigh;
        vactrol_ *= vactrolDecay;

        if (slewCoef > 0.0f) slewed_ += slewCoef * (held_ - slewed_);
        else slewed_ = held_;

        outputs[0].data[0][i] = clampOut(slewed_);
        outputs[1].data[0][i] = clampOut(vactrol_);
    }
}

void AnalogOverdriveModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void AnalogOverdriveModule::reset() noexcept
{
    toneState_ = 0.0f;
}

void AnalogOverdriveModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::analog_overdrive_drive: drive_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::analog_overdrive_mix: mix_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::analog_overdrive_symmetry: symmetry_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::analog_overdrive_tone: tone_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void AnalogOverdriveModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float bias = (symmetry_ - 0.5f) * 0.6f;
    const float toneCoeff = onePoleCoeff(200.0f * std::exp2(tone_ * 6.5f), sr);
    const float wet = mix_;

    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float driveCv = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const float drive = std::clamp(drive_ + driveCv, 0.0f, 1.0f);
        const float gain = 1.0f + drive * 28.0f;
        const float dc = std::tanh(bias * gain);
        const float shaped = std::tanh((in + bias) * gain) - dc;
        toneState_ += toneCoeff * (shaped - toneState_);
        outputs[0].data[0][i] = clampOut(in + (toneState_ - in) * wet);
    }
}

void LowPassGateModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void LowPassGateModule::reset() noexcept
{
    env_ = 0.0f;
    lp1_ = 0.0f;
    lp2_ = 0.0f;
    prevTrig_ = false;
}

void LowPassGateModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::low_pass_gate_mode: mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2); break;
        case spec::ParamId::low_pass_gate_attack: attackSeconds_ = std::clamp(value, 0.001f, 2.0f); break;
        case spec::ParamId::low_pass_gate_release: releaseSeconds_ = std::clamp(value, 0.001f, 4.0f); break;
        case spec::ParamId::low_pass_gate_resonance: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::low_pass_gate_ping: ping_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void LowPassGateModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float attackCoef = 1.0f - std::exp(-1.0f / (attackSeconds_ * sr));
    const float releaseCoef = std::exp(-1.0f / (releaseSeconds_ * sr));
    const float feedback = resonance_ * 0.85f;

    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float gate = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const float trig = inputs ? finiteOrZero(inputs[2].data[0][i]) : 0.0f;
        const bool trigHigh = trig > 0.5f;

        if (trigHigh && !prevTrig_) env_ = std::max(env_, 0.25f + 0.75f * ping_);
        prevTrig_ = trigHigh;

        if (gate > 0.5f) env_ += (1.0f - env_) * attackCoef;
        else env_ *= releaseCoef;
        env_ = std::clamp(env_, 0.0f, 1.0f);

        const float cutoff = 70.0f + 11000.0f * env_ * env_;
        const float coeff = std::clamp(onePoleCoeff(cutoff, sr), 0.0005f, 0.98f);
        const float driven = std::clamp(in - lp2_ * feedback, -2.0f, 2.0f);
        lp1_ = std::clamp(lp1_ + coeff * (driven - lp1_), -2.0f, 2.0f);
        lp2_ = std::clamp(lp2_ + coeff * (lp1_ - lp2_), -2.0f, 2.0f);

        float out = lp2_;
        if (mode_ == 0) out = in * env_;
        else if (mode_ == 2) out = lp2_ * env_;
        outputs[0].data[0][i] = clampOut(out);
    }
}

void SvfMoffatt12dbModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void SvfMoffatt12dbModule::reset() noexcept
{
    ic1_ = 0.0f;
    ic2_ = 0.0f;
}

void SvfMoffatt12dbModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::svf_moffatt_12db_cutoff: cutoffNorm_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::svf_moffatt_12db_resonance: resonance_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::svf_moffatt_12db_mode: mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2); break;
        default: break;
    }
}

void SvfMoffatt12dbModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float baseHz = 20.0f * std::exp2(cutoffNorm_ * 10.0f);
    const float modeRes = (mode_ == 0) ? 1.0f : (mode_ == 1 ? 0.95f : 0.9f);

    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float cutoffCv = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const float resCv = inputs ? finiteOrZero(inputs[2].data[0][i]) : 0.0f;

        const float hz = std::clamp(baseHz * std::exp2(cutoffCv * 5.0f), 20.0f, sr * 0.45f);
        const float res = std::clamp(resonance_ + resCv * 0.3f, 0.0f, 0.98f) * modeRes;
        const float g = std::tan(kPi * hz / sr);
        const float k = 2.0f - 2.0f * res;
        const float a1 = 1.0f / (1.0f + g * (g + k));
        const float a2 = g * a1;
        const float a3 = g * a2;

        const float v3 = in - ic2_;
        const float v1 = a1 * ic1_ + a2 * v3;
        const float v2 = ic2_ + a2 * ic1_ + a3 * v3;
        ic1_ = 2.0f * v1 - ic1_;
        ic2_ = 2.0f * v2 - ic2_;

        const float lp = v2;
        const float bp = v1;
        const float hp = in - k * v1 - v2;
        outputs[0].data[0][i] = clampOut(lp);
        outputs[1].data[0][i] = clampOut(bp);
        outputs[2].data[0][i] = clampOut(hp);
    }
}

void MorphOsc3340Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void MorphOsc3340Module::reset() noexcept
{
    phase_ = 0.0f;
    subPhase_ = 0.0f;
    prevSync_ = false;
}

void MorphOsc3340Module::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::morph_osc_3340_coarse: coarse_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::morph_osc_3340_fine: fine_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::morph_osc_3340_fm_amount: fmAmount_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::morph_osc_3340_morph: morph_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::morph_osc_3340_pulse_width: pulseWidth_ = std::clamp(value, 0.02f, 0.98f); break;
        case spec::ParamId::morph_osc_3340_sub_ratio: subRatio_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void MorphOsc3340Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float semitones = (coarse_ - 0.5f) * 48.0f + (fine_ - 0.5f);
    const int subDiv = 2 + static_cast<int>(std::lround(subRatio_ * 2.0f));

    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    outputs[3].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float vOct = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float fm = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const float sync = inputs ? finiteOrZero(inputs[2].data[0][i]) : 0.0f;
        const float pwCv = inputs ? finiteOrZero(inputs[3].data[0][i]) : 0.0f;

        const bool syncHigh = sync > 0.5f;
        if (syncHigh && !prevSync_)
        {
            phase_ = 0.0f;
            subPhase_ = 0.0f;
        }
        prevSync_ = syncHigh;

        const float octaves = vOct + semitones / 12.0f + fm * fmAmount_ * 2.0f;
        const float hz = kC4Hz * std::exp2(octaves);
        const float inc = std::clamp(hz / sr, 0.0f, 0.45f);

        const float tri = 1.0f - 4.0f * std::fabs(phase_ - 0.5f);
        const float saw = 2.0f * phase_ - 1.0f - polyBlep(phase_, inc);
        const float width = std::clamp(pulseWidth_ + pwCv * 0.45f, 0.02f, 0.98f);
        const float pulse = (phase_ < width ? 1.0f : -1.0f)
                          + polyBlep(phase_, inc)
                          - polyBlep(wrap01(phase_ - width), inc);

        float morphed = saw;
        if (morph_ < 0.5f)
        {
            const float t = morph_ * 2.0f;
            morphed = tri + (saw - tri) * t;
        }
        else
        {
            const float t = (morph_ - 0.5f) * 2.0f;
            morphed = saw + (pulse - saw) * t;
        }

        const float subInc = inc / static_cast<float>(subDiv);
        const float sub = (subPhase_ < 0.5f ? 1.0f : -1.0f)
                        + polyBlep(subPhase_, subInc)
                        - polyBlep(wrap01(subPhase_ - 0.5f), subInc);

        outputs[0].data[0][i] = clampOut(morphed);
        outputs[1].data[0][i] = clampOut(tri);
        outputs[2].data[0][i] = clampOut(pulse);
        outputs[3].data[0][i] = clampOut(sub);

        phase_ = wrap01(phase_ + inc);
        subPhase_ = wrap01(subPhase_ + subInc);
    }
}

void BbdDelayMn3207Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BbdDelayMn3207Module::reset() noexcept
{
    line_.fill(0.0f);
    writeIndex_ = 0;
    delaySmooth_ = std::clamp((0.01f + time_ * 0.89f) * static_cast<float>(sampleRate_), 1.0f, static_cast<float>(kLineSize - 2));
    lfoPhase_ = 0.0f;
    lowpassState_ = 0.0f;
}

void BbdDelayMn3207Module::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::bbd_delay_mn3207_time: time_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::bbd_delay_mn3207_feedback: feedback_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::bbd_delay_mn3207_mix: mix_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::bbd_delay_mn3207_mod_depth: modDepth_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

void BbdDelayMn3207Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float sr = static_cast<float>(sampleRate_);
    const float maxDelay = static_cast<float>(kLineSize - 2);
    const float baseSamples = (0.01f + time_ * 0.89f) * sr;
    const float delayCoeff = 1.0f - std::exp(-1.0f / (0.02f * sr));
    const float lfoInc = 0.15f / sr;
    const float bbdCoeff = onePoleCoeff(3800.0f, sr);

    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? finiteOrZero(inputs[0].data[0][i]) : 0.0f;
        const float timeCv = inputs ? finiteOrZero(inputs[1].data[0][i]) : 0.0f;
        const float fbCv = inputs ? finiteOrZero(inputs[2].data[0][i]) : 0.0f;

        lfoPhase_ = wrap01(lfoPhase_ + lfoInc);
        const float modulation = std::sin(2.0f * kPi * lfoPhase_) * modDepth_ * 600.0f;
        const float target = std::clamp(baseSamples + timeCv * 0.2f * sr + modulation, 1.0f, maxDelay);
        delaySmooth_ += (target - delaySmooth_) * delayCoeff;

        float readPos = static_cast<float>(writeIndex_) - delaySmooth_;
        while (readPos < 0.0f) readPos += static_cast<float>(kLineSize);
        const std::size_t i0 = static_cast<std::size_t>(readPos);
        const std::size_t i1 = (i0 + 1u) % kLineSize;
        const float frac = readPos - static_cast<float>(i0);
        const float delayed = line_[i0] + (line_[i1] - line_[i0]) * frac;

        lowpassState_ += bbdCoeff * (delayed - lowpassState_);
        const float wet = lowpassState_;
        const float fb = std::clamp(feedback_ + fbCv * 0.5f, 0.0f, 0.92f);
        const float toLine = std::clamp(in + wet * fb, -1.5f, 1.5f);

        line_[writeIndex_] = std::tanh(toLine);
        writeIndex_ = (writeIndex_ + 1u) % kLineSize;
        outputs[0].data[0][i] = clampOut(in + (wet - in) * mix_);
    }
}

} // namespace abd::axmod::dsp
