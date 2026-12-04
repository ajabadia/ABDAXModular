#include "Modules/KsolotiModules.h"
#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

namespace {
inline constexpr double kTwoPi = 6.28318530717958647692;

inline int noteForPitch(float vOct) noexcept
{
    return std::clamp(60 + static_cast<int>(std::lround(static_cast<double>(vOct) * 12.0)), 0, 127);
}

inline float readInput(const PortBus* inputs, std::uint16_t port, std::uint32_t voice, std::uint32_t sample) noexcept
{
    if (inputs == nullptr) return 0.0f;
    return readVoiceSample(inputs[port], voice, sample);
}
} // namespace

void MidiOutModule::prepare(double, std::uint32_t) noexcept
{
    reset();
}

void MidiOutModule::reset() noexcept
{
    gateHigh_.fill(false);
    lastNote_.fill(60);
    lastCc_.fill(0.0f);
}

void MidiOutModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::midi_out_channel)
        channelParam_ = static_cast<std::uint16_t>(std::clamp(static_cast<int>(std::lround(value)), 1, 16));
    else if (param == spec::ParamId::midi_out_cc_num)
        ccNumber_ = std::clamp(static_cast<int>(std::lround(value)), 0, 127);
}

void MidiOutModule::emit(const ProcessContext& ctx,
                         MidiEvent::Kind kind,
                         int note,
                         int controller,
                         float value,
                         std::uint32_t voice) noexcept
{
    if (ctx.midiOut == nullptr || voice >= kMaxPolyVoices) return;
    ctx.midiOut->push(MidiEvent{
        kind,
        std::clamp(note, 0, 127),
        std::clamp(controller, 0, 127),
        std::clamp(value, 0.0f, 1.0f),
        routePortHash_,
        effectiveChannel(),
        instanceKey_});
}

void MidiOutModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus*) noexcept
{
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 4);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitch = readInput(inputs, 0, voice, i);
            const float gate = readInput(inputs, 1, voice, i);
            const float velocity = readInput(inputs, 2, voice, i);
            const float ccValue = readInput(inputs, 3, voice, i);
            const bool high = gate > 0.5f;
            const int note = noteForPitch(pitch);

            if (high && (!gateHigh_[voice] || note != lastNote_[voice]))
            {
                if (gateHigh_[voice]) emit(ctx, MidiEvent::Kind::noteOff, lastNote_[voice], 0, 0.0f, voice);
                emit(ctx, MidiEvent::Kind::noteOn, note, 0, velocity, voice);
                lastNote_[voice] = note;
            }
            else if (!high && gateHigh_[voice])
            {
                emit(ctx, MidiEvent::Kind::noteOff, lastNote_[voice], 0, 0.0f, voice);
            }
            gateHigh_[voice] = high;

            if (std::abs(ccValue - lastCc_[voice]) > 0.002f)
            {
                emit(ctx, MidiEvent::Kind::controlChange, 0, ccNumber_, ccValue, voice);
                lastCc_[voice] = ccValue;
            }
        }
    }
}

void WavetableOscModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    buildTables();
    reset();
}

void WavetableOscModule::reset() noexcept
{
    phase_.fill(0.0);
}

void WavetableOscModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::wavetable_osc_coarse)
        coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
    else if (param == spec::ParamId::wavetable_osc_bank)
        bank_ = std::clamp(value, 0.0f, static_cast<float>(kBankCount - 1));
    else if (param == spec::ParamId::wavetable_osc_timbre)
        timbre_ = std::clamp(value, 0.0f, 1.0f);
}

float WavetableOscModule::harmonicAmp(std::size_t bank, int harmonic) noexcept
{
    if (harmonic < 1) return 0.0f;
    const float h = static_cast<float>(harmonic);
    switch (bank)
    {
        case 0:
            return harmonic == 1 ? 1.0f : 0.0f;
        case 1:
            if ((harmonic % 2) == 0) return 0.0f;
            return ((harmonic % 4) == 1 ? 1.0f : -1.0f) / (h * h);
        case 2:
            return 1.0f / h;
        case 3:
            return ((harmonic % 2) == 1) ? (1.0f / h) : 0.0f;
        default:
            return 0.0f;
    }
}

void WavetableOscModule::buildTables() noexcept
{
    for (std::size_t bank = 0; bank < kBankCount; ++bank)
    {
        for (std::size_t mip = 0; mip < kMipCount; ++mip)
        {
            const int limit = std::max(1, kMaxHarmonics >> static_cast<int>(mip));
            auto& table = tables_[bank][mip];
            float peak = 0.0f;
            for (std::size_t i = 0; i < kTableSize; ++i)
            {
                double sum = 0.0;
                const double phase = static_cast<double>(i) / static_cast<double>(kTableSize);
                for (int harmonic = 1; harmonic <= limit; ++harmonic)
                {
                    const float amp = harmonicAmp(bank, harmonic);
                    if (amp == 0.0f) continue;
                    sum += static_cast<double>(amp) * std::sin(kTwoPi * static_cast<double>(harmonic) * phase);
                }
                table[i] = static_cast<float>(sum);
                peak = std::max(peak, std::abs(table[i]));
            }
            if (peak > 1.0e-9f)
            {
                const float scale = 1.0f / peak;
                for (float& sample : table) sample *= scale;
            }
        }
    }
}

float WavetableOscModule::readTable(std::size_t bank, std::size_t mip, double phase) const noexcept
{
    const std::size_t b = std::min(bank, kBankCount - 1);
    const std::size_t m = std::min(mip, kMipCount - 1);
    double wrapped = phase - std::floor(phase);
    if (wrapped < 0.0) wrapped += 1.0;
    const double pos = wrapped * static_cast<double>(kTableSize);
    const std::size_t i0 = static_cast<std::size_t>(pos) & (kTableSize - 1);
    const std::size_t i1 = (i0 + 1) & (kTableSize - 1);
    const float frac = static_cast<float>(pos - std::floor(pos));
    const auto& table = tables_[b][m];
    return table[i0] + (table[i1] - table[i0]) * frac;
}

void WavetableOscModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float vOct = readInput(inputs, 0, voice, i);
            const float timbre = std::clamp(timbre_ + readInput(inputs, 1, voice, i), 0.0f, 1.0f);
            const float bankPos = std::clamp(bank_ + readInput(inputs, 2, voice, i) * 3.0f,
                                             0.0f, static_cast<float>(kBankCount - 1));
            const double note = 60.0 + static_cast<double>(coarseSemitones_) + static_cast<double>(vOct) * 12.0;
            const double hz = 440.0 * std::exp2((note - 69.0) / 12.0);
            const double inc = std::clamp(hz / sampleRate_, 0.0, 0.45);

            const double maxHarmonics = 0.5 / std::max(inc, 1.0e-9);
            std::size_t mip = 0;
            while (mip + 1 < kMipCount &&
                   static_cast<double>(kMaxHarmonics >> static_cast<int>(mip)) > maxHarmonics)
            {
                ++mip;
            }

            const std::size_t bank0 = std::min(static_cast<std::size_t>(bankPos), kBankCount - 1);
            const std::size_t bank1 = std::min(bank0 + 1, kBankCount - 1);
            const float bankFrac = bankPos - static_cast<float>(bank0);

            const float sine = readTable(0, mip, phase);
            const float toneA = (1.0f - timbre) * sine + timbre * readTable(bank0, mip, phase);
            const float toneB = (1.0f - timbre) * sine + timbre * readTable(bank1, mip, phase);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(toneA + (toneB - toneA) * bankFrac);

            phase += inc;
            if (phase >= 1.0) phase -= std::floor(phase);
        }
        phase_[voice] = phase;
    }
}

void TiarSelfPmModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void TiarSelfPmModule::reset() noexcept
{
    phase_.fill(0.0);
    lastOut_.fill(0.0f);
}

void TiarSelfPmModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::tiar_selfpm_coarse)
        coarseSemitones_ = std::clamp(value, -24.0f, 24.0f);
    else if (param == spec::ParamId::tiar_selfpm_fb_amt)
        feedback_ = std::clamp(value, 0.0f, 1.0f);
}

void TiarSelfPmModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        float last = lastOut_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float vOct = readInput(inputs, 0, voice, i);
            const float fm = readInput(inputs, 1, voice, i) * 0.5f;
            const double note = 60.0 + static_cast<double>(coarseSemitones_) + static_cast<double>(vOct) * 12.0;
            const double hz = 440.0 * std::exp2((note - 69.0) / 12.0);
            const double inc = std::clamp(hz / sampleRate_, 0.0, 0.45);

            float sum = 0.0f;
            for (int sub = 0; sub < 2; ++sub)
            {
                const double modulated = phase + static_cast<double>(last) * static_cast<double>(feedback_) * 0.9
                    + static_cast<double>(fm);
                const float out = static_cast<float>(std::sin(kTwoPi * modulated));
                last = out;
                sum += out;

                phase += inc * 0.5;
                if (phase >= 1.0) phase -= std::floor(phase);
            }
            outputs[0].data[voice][i] = PortBus::sanitizeSample(sum * 0.5f);
        }
        phase_[voice] = phase;
        lastOut_[voice] = last;
    }
}

void DrjMultiLfoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = (sampleRate > 1000.0) ? sampleRate : 48000.0;
    reset();
}

void DrjMultiLfoModule::reset() noexcept
{
    phase_.fill(0.0);
    prevReset_.fill(0.0f);
    for (float& held : held_) held = nextRandom();
}

void DrjMultiLfoModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::drj_multi_lfo_rate)
        rateHz_ = std::clamp(value, 0.01f, 40.0f);
    else if (param == spec::ParamId::drj_multi_lfo_shape)
        shape_ = std::clamp(static_cast<int>(std::lround(value)), 0, 4);
    else if (param == spec::ParamId::drj_multi_lfo_phase)
        phaseOffset_ = std::clamp(value, 0.0f, 1.0f);
}

float DrjMultiLfoModule::nextRandom() noexcept
{
    rngState_ ^= rngState_ << 13;
    rngState_ ^= rngState_ >> 17;
    rngState_ ^= rngState_ << 5;
    const float unit = static_cast<float>(rngState_ & 0x00FFFFFFu) / static_cast<float>(0x01000000u);
    return unit * 2.0f - 1.0f;
}

float DrjMultiLfoModule::shapeValue(int shape, double phase, float held) noexcept
{
    switch (shape)
    {
        case 0:
            return static_cast<float>(std::sin(kTwoPi * phase));
        case 1:
            return static_cast<float>(1.0 - 4.0 * std::abs(phase - 0.5));
        case 2:
            return static_cast<float>(2.0 * phase - 1.0);
        case 3:
            return phase < 0.5 ? 1.0f : -1.0f;
        case 4:
            return held;
        default:
            return 0.0f;
    }
}

void DrjMultiLfoModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    outputs[0].activeChannels = channels;
    const double increment = static_cast<double>(rateHz_) / sampleRate_;

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        double phase = phase_[voice];
        float held = held_[voice];
        float prevReset = prevReset_[voice];
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float reset = readInput(inputs, 0, voice, i);
            if (reset > 0.5f && prevReset <= 0.5f)
            {
                phase = 0.0;
                held = nextRandom();
            }
            prevReset = reset;

            double p = phase + static_cast<double>(phaseOffset_)
                + static_cast<double>(readInput(inputs, 1, voice, i));
            p -= std::floor(p);
            outputs[0].data[voice][i] = PortBus::sanitizeSample(shapeValue(shape_, p, held));

            phase += increment;
            if (phase >= 1.0)
            {
                phase -= std::floor(phase);
                held = nextRandom();
            }
        }
        phase_[voice] = phase;
        held_[voice] = held;
        prevReset_[voice] = prevReset;
    }
}

} // namespace abd::axmod::dsp
