#include "Modules/Wave1Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void MidiCvModule::prepare(double, std::uint32_t) noexcept
{
    reset();
}

void MidiCvModule::reset() noexcept
{
    gateHigh_ = false;
    pendingTrigger_ = false;
}

void MidiCvModule::noteOn(int midiNote, float velocity01) noexcept
{
    lastNote_ = std::clamp(midiNote, 0, 127);
    velocity_ = std::clamp(velocity01, 0.0f, 1.0f);
    gateHigh_ = true;
    pendingTrigger_ = true;
}

void MidiCvModule::noteOff(int midiNote) noexcept
{
    if (midiNote == lastNote_)
    {
        gateHigh_ = false;
    }
}

void MidiCvModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::midi_cv_bend_range)
    {
        bendRangeSemitones_ = std::clamp(value, 1.0f, 24.0f);
    }
}

void MidiCvModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const float vOct = static_cast<float>(lastNote_ - 60) / 12.0f + (pitchBend_ * bendRangeSemitones_) / 12.0f;
    const float gate = gateHigh_ ? 1.0f : 0.0f;

    for (int p = 0; p < 5; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        outputs[0].data[0][i] = vOct;
        outputs[1].data[0][i] = gate;
        outputs[2].data[0][i] = (i == 0 && pendingTrigger_) ? 1.0f : 0.0f;
        outputs[3].data[0][i] = velocity_;
        outputs[4].data[0][i] = modWheel_;
    }
    pendingTrigger_ = false;
}

void AdsrModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    env_.prepare(sampleRate);
    env_.setResetToZero(false);
    reset();
}

void AdsrModule::reset() noexcept
{
    env_.reset();
    prevGate_ = 0.0f;
    prevRetrig_ = 0.0f;
}

void AdsrModule::setParam(spec::ParamId param, float value) noexcept
{
    auto secToNorm = [](float sec, float maxSec) noexcept -> float {
        return std::cbrt(std::clamp((sec - 0.001f) / std::max(0.01f, maxSec - 0.001f), 0.0f, 1.0f));
    };

    switch (param)
    {
        case spec::ParamId::adsr_attack:
            env_.setAttack(secToNorm(value, 10.0f));
            break;
        case spec::ParamId::adsr_decay:
            env_.setDecay(secToNorm(value, 10.0f));
            break;
        case spec::ParamId::adsr_sustain:
            env_.setSustain(std::clamp(value, 0.0f, 1.0f));
            break;
        case spec::ParamId::adsr_release:
            env_.setRelease(secToNorm(value, 15.0f));
            break;
        default:
            break;
    }
}

void AdsrModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float gate = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float retrig = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;

        if ((gate > 0.5f && prevGate_ <= 0.5f) || (retrig > 0.5f && prevRetrig_ <= 0.5f && gate > 0.5f))
        {
            env_.noteOn(1.0f);
        }
        else if (gate <= 0.5f && prevGate_ > 0.5f)
        {
            env_.noteOff();
        }
        prevGate_ = gate;
        prevRetrig_ = retrig;

        const float level = PortBus::sanitizeSample(env_.getNextSample());
        outputs[0].data[0][i] = level;
        outputs[1].data[0][i] = 1.0f - level;
    }
}

void LfoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    lfo_.prepare(sampleRate);
    lfo_.setKeySyncMode(0);
    reset();
}

void LfoModule::reset() noexcept
{
    lfo_.reset(0.0f);
    prevReset_ = 0.0f;
}

void LfoModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::lfo_waveform:
        {
            const int w = std::clamp(static_cast<int>(std::lround(value)), 0, 4);
            if (w == 0)
                lfo_.setWaveformLFO2(abd::synth::LFOWaveformLFO2::Sine);
            else if (w == 1)
                lfo_.setWaveformLFO1(abd::synth::LFOWaveform::Triangle);
            else if (w == 2)
                lfo_.setWaveformLFO1(abd::synth::LFOWaveform::Sawtooth);
            else if (w == 3)
                lfo_.setWaveformLFO1(abd::synth::LFOWaveform::Square);
            else
                lfo_.setWaveformLFO1(abd::synth::LFOWaveform::SampleAndHold);
            break;
        }
        case spec::ParamId::lfo_rate:
            rateHz_ = std::clamp(value, 0.02f, 40.0f);
            lfo_.setFrequencyHz(rateHz_);
            break;
        case spec::ParamId::lfo_bipolar:
            bipolar_ = (value >= 0.5f);
            break;
        case spec::ParamId::lfo_phase:
            lfo_.reset(std::clamp(value, 0.0f, 1.0f));
            break;
        default:
            break;
    }
}

void LfoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float rateCv = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float resetSig = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        if (resetSig > 0.5f && prevReset_ <= 0.5f) lfo_.resetPhase();
        prevReset_ = resetSig;

        const float val = PortBus::sanitizeSample(lfo_.getNextSample(rateCv * 2.0f));
        outputs[0].data[0][i] = bipolar_ ? val : (val * 0.5f + 0.5f);
    }
}

void ClockSyncModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void ClockSyncModule::reset() noexcept
{
    phase_ = 0.0;
    prevPlaying_ = false;
}

void ClockSyncModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::clock_sync_bpm:
            bpm_ = std::clamp(value, 30.0f, 240.0f);
            break;
        case spec::ParamId::clock_sync_div:
            divIndex_ = std::clamp(static_cast<int>(std::lround(value)), 0, 5);
            break;
        case spec::ParamId::clock_sync_sync_host:
            syncToHost_ = (value >= 0.5f);
            break;
        default:
            break;
    }
}

void ClockSyncModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (!outputs) return;
    static constexpr double kDivMult[6] = {0.25, 0.5, 1.0, 2.0, 4.0, 8.0};
    const double effBpm = (syncToHost_ && ctx.bpm > 10.0) ? ctx.bpm : static_cast<double>(bpm_);
    const double inc = (effBpm / 60.0) * kDivMult[divIndex_] / std::max(1000.0, sampleRate_);
    const float bpmCv = static_cast<float>((effBpm - 120.0) / 120.0);
    const bool playing = syncToHost_ ? ctx.transportPlaying : true;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));

    for (int p = 0; p < 4; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool startEdge = playing && !prevPlaying_;
        prevPlaying_ = playing;
        if (startEdge) phase_ = 0.0;

        float clk = 0.0f;
        if (playing)
        {
            const double next = phase_ + inc;
            if (next >= 1.0 || startEdge) clk = 1.0f;
            phase_ = next - std::floor(next);
        }

        outputs[0].data[0][i] = clk;
        outputs[1].data[0][i] = startEdge ? 1.0f : 0.0f;
        outputs[2].data[0][i] = playing ? 1.0f : 0.0f;
        outputs[3].data[0][i] = bpmCv;
    }
}

} // namespace abd::axmod::dsp
