#include "Modules/Wave27MutableModules.h"

#include "Core/Polyphony.h"

#include <algorithm>
#include <cmath>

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

float noiseFrom(std::uint32_t& state) noexcept
{
    return static_cast<float>(nextWord(state) >> 9) * (1.0f / 4194304.0f) - 1.0f;
}

float clampState(float value) noexcept
{
    return std::clamp(value, -8.0f, 8.0f);
}

} // namespace

// ------------------------------------------------------------ brds_sawswarm ---

void BrdsSawswarmModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsSawswarmModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsSawswarmModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_sawswarm_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_sawswarm_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_sawswarm_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsSawswarmModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 5);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);

        // Braids: detune = ((timbre * 32767 + 1024) ^ 2) >> 9, spread over seven saws.
        const double timbreParam = static_cast<double>(timbre) * 32767.0;
        const double detuneStep = (timbreParam + 1024.0) * (timbreParam + 1024.0)
            / (512.0 * 65536.0 * 128.0);
        // Braids: the SVF cutoff sits +-64 semitones around the note (knee at 1/3).
        const double colorParam = static_cast<double>(color) * 32767.0;
        const double colorOffset = ((colorParam < 10922.0)
            ? (colorParam - 10922.0) * 0.75
            : (colorParam - 10922.0) * 0.375) / 128.0;

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitchCv = readInput(inputs, 0, voice, i);
            const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
            const double increment = hzFromNote(note) / sampleRate_;

            const float sync = readInput(inputs, 3, voice, i);
            if (sync > 0.0f && st.prevSync <= 0.0f) st.phase.fill(0.0);
            st.prevSync = sync;

            const float strike = readInput(inputs, 4, voice, i);
            if (strike > 0.5f && st.prevStrike <= 0.5f)
            {
                for (std::uint32_t p = 0; p < kPartials; ++p)
                    st.phase[p] = static_cast<double>(noiseFrom(st.rng)) * 0.5 + 0.5;
            }
            st.prevStrike = strike;

            float sum = 0.0f;
            for (std::uint32_t p = 0; p < kPartials; ++p)
            {
                const double semitones = detuneStep * (static_cast<double>(p) - 3.0);
                const double partialIncrement = increment * std::exp2(semitones / 12.0);
                double phase = st.phase[p] + partialIncrement;
                if (phase >= 1.0) phase -= std::floor(phase);
                st.phase[p] = phase;
                sum += static_cast<float>(2.0 * phase - 1.0);
            }
            sum *= 0.875f / static_cast<float>(kPartials);

            // Moderate overdrive and resonant SVF high-pass, both from Braids.
            const float driven = std::tanh(2.0f * sum) * 1.0372f;
            const double cutoffHz = std::clamp(hzFromNote(note + colorOffset), 20.0, 6000.0);
            const float f = static_cast<float>(std::min(2.0 * std::sin(kPi * cutoffHz / sampleRate_), 0.765));
            const float notch = driven - 1.99f * st.band;
            st.low = clampState(st.low + f * st.band);
            const float high = notch - st.low;
            st.band = clampState(st.band + f * high);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(high * 0.9f);
        }
    }
}

// --------------------------------------------------------------- brds_vosim ---

void BrdsVosimModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsVosimModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsVosimModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_vosim_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_vosim_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_vosim_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsVosimModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        // Braids: formant frequency is absolute (parameter / 2 in 1/128 semitones).
        const double formantIncrement[2] = {
            std::clamp(hzFromNote(static_cast<double>(timbre) * 128.0), 20.0, sampleRate_ * 0.45) / sampleRate_,
            std::clamp(hzFromNote(static_cast<double>(color) * 128.0), 20.0, sampleRate_ * 0.45) / sampleRate_ };

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitchCv = readInput(inputs, 0, voice, i);
            const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
            const double increment = hzFromNote(note) / sampleRate_;

            const float sync = readInput(inputs, 3, voice, i);
            if (sync > 0.0f && st.prevSync <= 0.0f)
            {
                st.phase = 0.0;
                st.formant[0] = 0.0;
                st.formant[1] = 0.0;
            }
            st.prevSync = sync;

            st.phase += increment;
            const bool wrapped = st.phase >= 1.0;
            if (wrapped) st.phase -= std::floor(st.phase);

            float sample = 0.0f;
            if (!wrapped)
            {
                // Braids' lut_bell: fast half-Hann attack (1/16) then a long fall.
                const double u = st.phase;
                const double window = (u < 0.0625)
                    ? 0.5 * (1.0 - std::cos(kTwoPi * (u * 16.0) / 31.0))
                    : 0.5 * (1.0 + std::cos(kPi * (u - 0.0625) / 0.9375));
                float formants = 0.0f;
                for (std::uint32_t f = 0; f < 2; ++f)
                {
                    st.formant[f] += formantIncrement[f];
                    if (st.formant[f] >= 1.0) st.formant[f] -= std::floor(st.formant[f]);
                    const float gain = (f == 0) ? 0.5f : 0.25f;
                    formants += gain * static_cast<float>(std::sin(kTwoPi * st.formant[f]));
                }
                sample = formants * static_cast<float>(window);
            }
            else
            {
                st.formant[0] = 0.0;
                st.formant[1] = 0.0;
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(sample * 1.2f);
        }
    }
}

// ------------------------------------------------------------------ brds_fm ---

void BrdsFmModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsFmModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsFmModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_fm_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_fm_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_fm_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsFmModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        // Braids: modulator = (12 st + (color - 1/2) * 128 st) / 2, index up to 2*pi.
        const double ratio = std::exp2((12.0 + (static_cast<double>(color) - 0.5) * 128.0) / 12.0) * 0.5;
        const float index = timbre * static_cast<float>(kTwoPi);

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitchCv = readInput(inputs, 0, voice, i);
            const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
            const double carrierIncrement = hzFromNote(note) / sampleRate_;

            const float modulator = static_cast<float>(std::sin(kTwoPi * st.modulator));
            const float sample = static_cast<float>(std::sin(kTwoPi * st.carrier + static_cast<double>(index) * modulator));

            st.carrier += carrierIncrement;
            if (st.carrier >= 1.0) st.carrier -= std::floor(st.carrier);
            st.modulator += carrierIncrement * ratio;
            if (st.modulator >= 1.0) st.modulator -= std::floor(st.modulator);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(sample * 0.9f);
        }
    }
}

// ----------------------------------------------------------- brds_feedbackfm ---

void BrdsFeedbackFmModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsFeedbackFmModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsFeedbackFmModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_feedbackfm_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_feedbackfm_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_feedbackfm_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsFeedbackFmModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 3);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        // Braids: modulator = (12 st + (color - 1/2) * 128 st) / 2.
        const double ratio = std::exp2((12.0 + (static_cast<double>(color) - 0.5) * 128.0) / 12.0) * 0.5;

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitchCv = readInput(inputs, 0, voice, i);
            const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
            const double carrierIncrement = hzFromNote(note) / sampleRate_;

            // Braids: the index shrinks as the note goes up so the feedback
            // stays stable; color shifts that knee up or down.
            const double attenRaw = note * 128.0 - 9216.0
                + (static_cast<double>(color) * 32767.0 - 16384.0) * 0.5;
            const float attenuation = static_cast<float>(
                std::clamp(32767.0 - 4.0 * attenRaw, 0.0, 32767.0) / 32768.0);

            // Braids: the previous sample shifts the modulator by up to 1/8 cycle.
            const double modulator = std::sin(kTwoPi * (st.modulator + static_cast<double>(st.previous) * 0.125));
            // Braids packs this as (sine * index * attenuation) << 1 over 2^32,
            // i.e. at most half a cycle of offset.
            const double pm = 0.5 * modulator * static_cast<double>(timbre * attenuation);
            const float sample = static_cast<float>(std::sin(kTwoPi * (st.carrier + pm)));
            st.previous = sample;

            st.carrier += carrierIncrement;
            if (st.carrier >= 1.0) st.carrier -= std::floor(st.carrier);
            st.modulator += carrierIncrement * ratio;
            if (st.modulator >= 1.0) st.modulator -= std::floor(st.modulator);

            outputs[0].data[voice][i] = PortBus::sanitizeSample(sample * 0.9f);
        }
    }
}

// -------------------------------------------------------------- brds_plucked ---

void BrdsPluckedModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsPluckedModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsPluckedModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_plucked_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_plucked_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_plucked_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsPluckedModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float timbreParam = timbre * 32767.0f;
        // Braids: above the middle the line updates rarely (bright, ringing);
        // below it every write is averaged and the loss grows with the detune.
        const std::uint32_t updateProbability = (timbreParam < 16384.0f)
            ? 65535u
            : static_cast<std::uint32_t>(131072.0f - std::floor(timbreParam / 8.0f) * 31.0f);

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float pitchCv = readInput(inputs, 0, voice, i);
            const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
            // Braids doubles the increment at the top of RenderPlucked: the
            // string sounds one octave above the note.
            const double hz = std::clamp(2.0 * hzFromNote(note),
                                         sampleRate_ / static_cast<double>(kLineSize), 12000.0);
            const double delaySamples = sampleRate_ / hz;

            const float strike = readInput(inputs, 3, voice, i);
            if (strike > 0.5f && st.prevStrike <= 0.5f)
            {
                st.activeString = (st.activeString + 1u) % kStrings;
                StringState& s = st.strings[st.activeString];
                // Braids: keep at least 512 samples per period at 96 kHz, which
                // halves the line and doubles the oversampling for short strings.
                s.shift = 0;
                double period96 = 96000.0 / hz;
                while (period96 * static_cast<double>(1u << s.shift) < 512.0) ++s.shift;
                s.size = kLineSize >> s.shift;
                s.mask = s.size - 1u;
                s.write = 0;
                // Deliberate deviation: Braids keeps whatever was below the
                // excitation pointer, so its attack inherits the previous note.
                // Clearing makes every pluck start from a known state.
                s.line.fill(0.0f);
                // Braids only indexes phase modulo the line, so re-align the
                // cursor when the oversampling shift changes the line length.
                s.pos = std::fmod(s.pos, static_cast<double>(s.size));
                const double width = 1.5 * static_cast<double>(color) * 32767.0;
                s.initRemaining = static_cast<std::uint32_t>(
                    static_cast<double>(s.size) * (8192.0 + width) / 65536.0);
                if (s.initRemaining == 0u) s.initRemaining = 1u;
                s.delaySamples = delaySamples;
                s.minDelaySamples = delaySamples * 0.5;  // at most one octave up
                s.active = true;
            }
            st.prevStrike = strike;

            // Braids: loss = (4096 - period_96k>>14) scaled by the low half of
            // the timbre; the high half sustains with no loss at all.
            float loss = 4096.0f - static_cast<float>(hz * 2.7306667);
            loss = std::max(loss, 256.0f);
            loss = (timbreParam < 16384.0f)
                ? loss * (16384.0f - timbreParam) / 16384.0f
                : 0.0f;
            const float gain = 1.0f - loss / 32768.0f;

            float sample = 0.0f;
            for (std::uint32_t k = 0; k < kStrings; ++k)
            {
                StringState& s = st.strings[k];
                if (!s.active) continue;
                // Braids only retunes the string that was struck last; older
                // strings keep the pitch they had, so overlapping plucks hold.
                if (k == st.activeString)
                    s.delaySamples = std::max(delaySamples, s.minDelaySamples);

                if (s.initRemaining > 0u)
                {
                    --s.initRemaining;
                    const std::uint32_t index = s.initRemaining;
                    const float excitation = 0.25f * (s.line[index] + 3.0f * noiseFrom(s.rng));
                    s.line[index] = excitation;
                    sample += excitation;
                    continue;
                }

                s.pos += static_cast<double>(s.size) / s.delaySamples;
                while (s.pos >= static_cast<double>(s.size)) s.pos -= static_cast<double>(s.size);
                const std::uint32_t readPtr = (static_cast<std::uint32_t>(s.pos) + 2u) & s.mask;

                std::uint32_t w = s.write;
                while (w != readPtr)
                {
                    const std::uint32_t next = (w + 1u) & s.mask;
                    if ((nextWord(s.rng) & 0xffffu) <= updateProbability)
                    {
                        const float averaged = 0.5f * (s.line[w] + s.line[next]);
                        s.line[w] = (loss > 0.0f) ? averaged * gain : averaged;
                    }
                    w = next;
                }
                s.write = w;

                const double base = std::floor(s.pos);
                const std::uint32_t i0 = static_cast<std::uint32_t>(base) & s.mask;
                const std::uint32_t i1 = (i0 + 1u) & s.mask;
                const float frac = static_cast<float>(s.pos - base);
                sample += s.line[i0] + (s.line[i1] - s.line[i0]) * frac;
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(std::clamp(sample, -1.0f, 1.0f));
        }
    }
}

// ----------------------------------------------------------- brds_struckbell ---

void BrdsStruckBellModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void BrdsStruckBellModule::reset() noexcept
{
    state_.fill(VoiceState{});
}

void BrdsStruckBellModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::brds_struckbell_pitch: semitones_ = std::clamp(value, -24.0f, 24.0f); break;
        case spec::ParamId::brds_struckbell_timbre: timbre_ = std::clamp(value, 0.0f, 127.0f); break;
        case spec::ParamId::brds_struckbell_color: color_ = std::clamp(value, 0.0f, 127.0f); break;
        default: break;
    }
}

void BrdsStruckBellModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    // Inharmonic partial ratios and amplitudes measured from Braids' StruckBell.
    static constexpr double kPartialSemitones[kPartials] = {
        -10.03, -10.02, -1.44, -1.43, 3.01, 9.18, 12.0, 17.45, 19.02, 22.92, 24.30 };
    static constexpr float kPartialAmplitudes[kPartials] = {
        0.25f, 0.1675f, 0.25f, 0.45f, 0.667f, 0.4175f, 0.365f, 0.3325f, 0.3325f, 0.1875f, 0.3325f };
    static constexpr std::uint16_t kDecayLong[kPartials] = {
        65533, 65533, 65533, 65532, 65531, 65531, 65530, 65529, 65527, 65523, 65519 };
    static constexpr std::uint16_t kDecayShort[kPartials] = {
        65308, 65283, 65186, 65123, 64839, 64889, 64632, 64409, 64038, 63302, 62575 };

    for (std::uint32_t voice = 0; voice < channels; ++voice)
    {
        VoiceState& st = state_[voice];
        const float timbre = std::clamp((timbre_ + readInput(inputs, 1, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float color = std::clamp((color_ + readInput(inputs, 2, voice, 0) * 127.0f) * (1.0f / 127.0f), 0.0f, 1.0f);
        const float pitchCv = readInput(inputs, 0, voice, 0);
        const double note = 60.0 + static_cast<double>(semitones_) + static_cast<double>(pitchCv) * 12.0;
        // Braids: color adds up to two semitones, sharp on odd partials, flat on even.
        const double detune = static_cast<double>(color) * 2.0;

        for (std::uint32_t p = 0; p < kPartials; ++p)
        {
            const double offset = kPartialSemitones[p] + ((p & 1u) ? detune : -detune);
            // Braids doubles the partial increments: the bell sits one octave up.
            st.increment[p] = 2.0 * hzFromNote(note + offset) / sampleRate_;
        }

        // Braids: timbre blends each partial between its short and long decay;
        // at the top the bell drones with no energy loss.
        std::array<float, kPartials> decay{};
        if (timbre * 32767.0f >= 32000.0f)
        {
            decay.fill(1.0f);
        }
        else
        {
            const float balanceUnits = static_cast<float>(
                static_cast<int>(32767.0f - timbre * 32767.0f) >> 8);
            const float balance = (balanceUnits * balanceUnits) / 128.0f;
            for (std::uint32_t p = 0; p < kPartials; ++p)
            {
                const float lng = static_cast<float>(kDecayLong[p]);
                const float shr = static_cast<float>(kDecayShort[p]);
                decay[p] = (lng - (lng - shr) * balance / 128.0f) / 65536.0f;
            }
        }

        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float strike = readInput(inputs, 3, voice, i);
            if (strike > 0.5f && st.prevStrike <= 0.5f)
            {
                for (std::uint32_t p = 0; p < kPartials; ++p)
                {
                    st.amp[p] = kPartialAmplitudes[p];
                    st.phase[p] = 0.25;
                }
            }
            st.prevStrike = strike;

            float sum = 0.0f;
            for (std::uint32_t p = 0; p < kPartials; ++p)
            {
                sum += st.amp[p] * static_cast<float>(std::sin(kTwoPi * st.phase[p]));
                st.phase[p] += st.increment[p];
                if (st.phase[p] >= 1.0) st.phase[p] -= std::floor(st.phase[p]);
                st.amp[p] *= decay[p];
            }

            outputs[0].data[voice][i] = PortBus::sanitizeSample(sum * 0.22f);
        }
    }
}

// -------------------------------------------------------------- rngs_reverb ---

void RngsReverbModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    static constexpr std::uint32_t kSizes[kNumLines] = {
        150, 214, 319, 527, 2182, 2690, 4501, 2525, 2197, 6312 };
    for (std::uint32_t i = 0; i < kNumLines; ++i) lines_[i].size = kSizes[i];
    reset();
}

void RngsReverbModule::reset() noexcept
{
    for (auto& line : lines_)
    {
        line.buffer.fill(0.0f);
        line.pos = 0;
    }
    lp1_ = 0.0f;
    lp2_ = 0.0f;
}

void RngsReverbModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::rngs_reverb_amount: amount_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::rngs_reverb_time: time_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::rngs_reverb_diffusion: diffusion_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::rngs_reverb_gain: gain_ = std::clamp(value, 0.0f, 1.0f); break;
        case spec::ParamId::rngs_reverb_lowpass: lowpass_ = std::clamp(value, 0.0f, 1.0f); break;
        default: break;
    }
}

float RngsReverbModule::allpass(DelayLine& line, float input, float gain) noexcept
{
    // Rings' WriteAllPass: the delay stores x - g*read, the output is x*g + read*(1 - g^2).
    const float delayed = line.buffer[line.pos];
    const float output = gain * input + (1.0f - gain * gain) * delayed;
    line.buffer[line.pos] = input - gain * delayed;
    if (++line.pos >= line.size) line.pos = 0;
    return output;
}

float RngsReverbModule::readDelay(const DelayLine& line, std::uint32_t samples) const noexcept
{
    const std::uint32_t size = std::max(line.size, 1u);
    const std::uint32_t offset = samples % size;
    const std::uint32_t index = (line.pos + size - offset) % size;
    return line.buffer[index];
}

void RngsReverbModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (outputs == nullptr) return;
    const std::uint32_t n = blockSamples(ctx);
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;

    const float kap = 0.25f + diffusion_ * 0.5f;
    const float feedback = 0.2f + time_ * 0.75f;
    const float lpCoefficient = 0.05f + lowpass_ * 0.9f;
    const float inputGain = 0.05f + gain_ * 0.65f;

    const auto writeDelay = [](DelayLine& line, float value) {
        line.buffer[line.pos] = value;
        if (++line.pos >= line.size) line.pos = 0;
    };

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float inL = readInput(inputs, 0, 0, i);
        const float inR = readInput(inputs, 1, 0, i);
        const float input = (inL + inR) * 0.5f * inputGain;

        float diffused = input;
        diffused = allpass(lines_[0], diffused, -kap);
        diffused = allpass(lines_[1], diffused, -kap);
        diffused = allpass(lines_[2], diffused, -kap);
        diffused = allpass(lines_[3], diffused, -kap);

        const float tailRight = readDelay(lines_[9], 6261) * feedback;
        lp1_ = clampState(lp1_ + lpCoefficient * ((diffused + tailRight) - lp1_));
        float loopL = allpass(lines_[4], lp1_, kap);
        loopL = allpass(lines_[5], loopL, -kap);
        writeDelay(lines_[6], loopL);
        const float wetL = loopL * 2.0f;

        const float tailLeft = readDelay(lines_[6], 4460) * feedback;
        lp2_ = clampState(lp2_ + lpCoefficient * ((diffused + tailLeft) - lp2_));
        float loopR = allpass(lines_[7], lp2_, -kap);
        loopR = allpass(lines_[8], loopR, kap);
        writeDelay(lines_[9], loopR);
        const float wetR = loopR * 2.0f;

        outputs[0].data[0][i] = PortBus::sanitizeSample(std::clamp(inL + (wetL - inL) * amount_, -4.0f, 4.0f));
        outputs[1].data[0][i] = PortBus::sanitizeSample(std::clamp(inR + (wetR - inR) * amount_, -4.0f, 4.0f));
    }
}

} // namespace abd::axmod::dsp
