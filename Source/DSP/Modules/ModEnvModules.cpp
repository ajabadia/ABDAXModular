#include "Modules/Wave1Modules.h"
#include "Core/Polyphony.h"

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
    voiceAge_ = 0;
    for (Voice& voice : voices_)
        voice = Voice{};
}

void MidiCvModule::setVoiceCount(int voices) noexcept
{
    const int next = std::clamp(voices, 1, static_cast<int>(kMaxPolyVoices));
    if (next == voiceCount_) return;

    const bool wasMono = (voiceCount_ == 1);
    voiceCount_ = next;

    if (voiceCount_ == 1)
    {
        int newest = -1;
        std::uint32_t newestAge = 0;
        for (int i = 0; i < static_cast<int>(kMaxPolyVoices); ++i)
        {
            const Voice& voice = voices_[static_cast<std::size_t>(i)];
            if (voice.gate && (newest < 0 || voice.age >= newestAge))
            {
                newest = i;
                newestAge = voice.age;
            }
        }
        if (newest >= 0)
        {
            lastNote_ = voices_[static_cast<std::size_t>(newest)].note;
            velocity_ = voices_[static_cast<std::size_t>(newest)].velocity;
            gateHigh_ = true;
            pendingTrigger_ = true;
        }
        else
        {
            gateHigh_ = false;
            pendingTrigger_ = false;
        }
        for (Voice& voice : voices_)
            voice = Voice{};
    }
    else
    {
        for (int i = voiceCount_; i < static_cast<int>(kMaxPolyVoices); ++i)
            voices_[static_cast<std::size_t>(i)] = Voice{};

        if (wasMono && gateHigh_)
        {
            Voice& voice = voices_[0];
            voice.note = lastNote_;
            voice.velocity = velocity_;
            voice.gate = true;
            voice.trigger = true;
            voice.age = ++voiceAge_;
        }
    }
}

int MidiCvModule::findVoiceForNote(int midiNote) const noexcept
{
    for (int i = 0; i < voiceCount_; ++i)
    {
        const Voice& voice = voices_[static_cast<std::size_t>(i)];
        if (voice.gate && voice.note == midiNote) return i;
    }
    return -1;
}

int MidiCvModule::findFreeVoice() const noexcept
{
    for (int i = 0; i < voiceCount_; ++i)
    {
        if (!voices_[static_cast<std::size_t>(i)].gate) return i;
    }
    return -1;
}

int MidiCvModule::findOldestVoice() const noexcept
{
    int oldest = 0;
    std::uint32_t oldestAge = voices_[0].age;
    for (int i = 1; i < voiceCount_; ++i)
    {
        if (voices_[static_cast<std::size_t>(i)].age < oldestAge)
        {
            oldest = i;
            oldestAge = voices_[static_cast<std::size_t>(i)].age;
        }
    }
    return oldest;
}

void MidiCvModule::noteOnPolyphonic(int midiNote, float velocity01) noexcept
{
    int voiceIndex = findVoiceForNote(midiNote);
    if (voiceIndex < 0) voiceIndex = findFreeVoice();
    if (voiceIndex < 0) voiceIndex = findOldestVoice();

    Voice& voice = voices_[static_cast<std::size_t>(voiceIndex)];
    voice.note = midiNote;
    voice.velocity = velocity01;
    voice.gate = true;
    voice.trigger = true;
    voice.age = ++voiceAge_;
}

void MidiCvModule::noteOffPolyphonic(int midiNote) noexcept
{
    for (int i = 0; i < voiceCount_; ++i)
    {
        Voice& voice = voices_[static_cast<std::size_t>(i)];
        if (voice.gate && voice.note == midiNote)
            voice = Voice{};
    }
    if (midiNote == lastNote_)
        gateHigh_ = false;
}

int MidiCvModule::activeVoiceCount() const noexcept
{
    if (voiceCount_ == 1) return gateHigh_ ? 1 : 0;
    int active = 0;
    for (int i = 0; i < voiceCount_; ++i)
        if (voices_[static_cast<std::size_t>(i)].gate) ++active;
    return active;
}

void MidiCvModule::noteOn(int midiNote, float velocity01) noexcept
{
    lastNote_ = std::clamp(midiNote, 0, 127);
    velocity_ = std::clamp(velocity01, 0.0f, 1.0f);
    gateHigh_ = true;
    pendingTrigger_ = true;
    if (voiceCount_ > 1)
        noteOnPolyphonic(lastNote_, velocity_);
}

void MidiCvModule::noteOff(int midiNote) noexcept
{
    if (voiceCount_ > 1)
    {
        noteOffPolyphonic(std::clamp(midiNote, 0, 127));
        return;
    }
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
    else if (param == spec::ParamId::midi_cv_voices)
    {
        setVoiceCount(static_cast<int>(std::lround(value)));
    }
}

void MidiCvModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));

    if (voiceCount_ <= 1)
    {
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
        return;
    }

    const std::uint32_t channels = static_cast<std::uint32_t>(voiceCount_);
    for (int p = 0; p < 5; ++p) outputs[p].activeChannels = channels;

    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        Voice& voice = voices_[static_cast<std::size_t>(channel)];
        const float vOct = voice.gate
            ? static_cast<float>(voice.note - 60) / 12.0f + (pitchBend_ * bendRangeSemitones_) / 12.0f
            : 0.0f;
        const float gate = voice.gate ? 1.0f : 0.0f;
        const float trigger = voice.trigger ? 1.0f : 0.0f;
        const float velocity = voice.gate ? voice.velocity : 0.0f;

        for (std::uint32_t i = 0; i < n; ++i)
        {
            outputs[0].data[channel][i] = vOct;
            outputs[1].data[channel][i] = gate;
            outputs[2].data[channel][i] = (i == 0) ? trigger : 0.0f;
            outputs[3].data[channel][i] = velocity;
            outputs[4].data[channel][i] = modWheel_;
        }
        voice.trigger = false;
    }
}

namespace {

constexpr float kAttackMaxSec = 10.0f;
constexpr float kDecayMaxSec = 10.0f;
constexpr float kReleaseMaxSec = 15.0f;

// El spec guarda los tiempos en segundos con curva cubica; este es el mismo
// mapeo al 0..1 del envelope que usa el editor. maxSec siempre supera 0.001 s
// (10 s ataque/decay y 15 s release), asi que el divisor no necesita guarda.
float secToNorm(float sec, float maxSec) noexcept
{
    return std::cbrt(std::clamp((sec - 0.001f) / (maxSec - 0.001f), 0.0f, 1.0f));
}

// Un CV bipolar multiplica el tiempo por 2^cv: +1 lo dobla y -1 lo parte a la mitad.
float timeModFactor(float cv) noexcept
{
    return std::exp2(std::clamp(cv, -1.0f, 1.0f));
}

} // namespace

void AdsrModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (auto& env : env_) env.prepare(sampleRate);
    reset();
}

void AdsrModule::reset() noexcept
{
    for (auto& env : env_) env.reset();
    prevGate_.fill(0.0f);
    prevRetrig_.fill(0.0f);
    cvValid_.fill(false);
    timesDirty_.fill(true);
    lastChannels_ = 1;
}

void AdsrModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::adsr_attack:
            attackSec_ = std::clamp(value, 0.001f, kAttackMaxSec);
            break;
        case spec::ParamId::adsr_decay:
            decaySec_ = std::clamp(value, 0.001f, kDecayMaxSec);
            break;
        case spec::ParamId::adsr_sustain:
            sustain_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::adsr_release:
            releaseSec_ = std::clamp(value, 0.001f, kReleaseMaxSec);
            break;
        default:
            return;
    }
    // El siguiente proceso reaplica los tiempos con los CV reales: no se toca el
    // envelope de todas las voces en el hilo de control.
    timesDirty_.fill(true);
}

// Los CV de tiempo entran en octavas y el de sustain se suma al nivel. El
// envelope recalcula sus pendientes sin tocar el nivel ni la etapa actuales, asi
// que se puede refrescar en cada bloque sin cortar la envolvente.
void AdsrModule::applyTimes(std::size_t channel, float attackCv, float decayCv,
                            float sustainCv, float releaseCv) noexcept
{
    auto& env = env_[channel];
    // Los cuatro valores llegan en el mismo bloque: una sola actualizacion de pendientes.
    env.setTimes(
        secToNorm(attackSec_ * timeModFactor(attackCv), kAttackMaxSec),
        secToNorm(decaySec_ * timeModFactor(decayCv), kDecayMaxSec),
        std::clamp(sustain_ + sustainCv, 0.0f, 1.0f),
        secToNorm(releaseSec_ * timeModFactor(releaseCv), kReleaseMaxSec));
}

void AdsrModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 2, channels);

    if (channels < lastChannels_)
    {
        for (std::uint32_t v = channels; v < lastChannels_; ++v)
        {
            env_[v].reset();
            prevGate_[v] = 0.0f;
            prevRetrig_[v] = 0.0f;
        }
    }
    lastChannels_ = channels;

    // El refresco es por bloque y por voz: solo recalcula pendientes cuando un CV
    // cambio o un mando se movio; con los CV quietos no hay trabajo de exp/cbrt.
    for (std::uint32_t channel = 0; channel < channels; ++channel)
    {
        auto& env = env_[channel];
        const float attackCv = inputs ? readVoiceSample(inputs[2], channel, 0) : 0.0f;
        const float decayCv = inputs ? readVoiceSample(inputs[3], channel, 0) : 0.0f;
        const float sustainCv = inputs ? readVoiceSample(inputs[4], channel, 0) : 0.0f;
        const float releaseCv = inputs ? readVoiceSample(inputs[5], channel, 0) : 0.0f;
        auto& cached = cvCache_[channel];
        const bool cvChanged = !cvValid_[channel] || cached[0] != attackCv || cached[1] != decayCv
                            || cached[2] != sustainCv || cached[3] != releaseCv;
        if (timesDirty_[channel] || cvChanged)
        {
            cached[0] = attackCv;
            cached[1] = decayCv;
            cached[2] = sustainCv;
            cached[3] = releaseCv;
            cvValid_[channel] = true;
            timesDirty_[channel] = false;
            applyTimes(channel, attackCv, decayCv, sustainCv, releaseCv);
        }
        for (std::uint32_t i = 0; i < n; ++i)
        {
            const float gate = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            const float retrig = inputs ? readVoiceSample(inputs[1], channel, i) : 0.0f;

            if ((gate > 0.5f && prevGate_[channel] <= 0.5f) ||
                (retrig > 0.5f && prevRetrig_[channel] <= 0.5f && gate > 0.5f))
            {
                env.noteOn(1.0f);
            }
            else if (gate <= 0.5f && prevGate_[channel] > 0.5f)
            {
                env.noteOff();
            }
            prevGate_[channel] = gate;
            prevRetrig_[channel] = retrig;

            const float level = PortBus::sanitizeSample(env.getNextSample());
            outputs[0].data[channel][i] = level;
            outputs[1].data[channel][i] = 1.0f - level;
        }
    }
}

void LfoModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    sampleRate_ = sampleRate > 1000.0 ? static_cast<float>(sampleRate) : 48000.0f;
    lfo_.prepare(sampleRate);
    lfo_.setKeySyncMode(0);
    reset();
}

void LfoModule::reset() noexcept
{
    lfo_.reset(0.0f);
    pwPhase_ = 0.0f;
    prevReset_ = 0.0f;
}

void LfoModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::lfo_waveform:
        {
            const int w = std::clamp(static_cast<int>(std::lround(value)), 0, 4);
            waveform_ = w;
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
        case spec::ParamId::lfo_bipolar: bipolar_ = (value >= 0.5f); break;
        case spec::ParamId::lfo_phase: pwPhase_ = std::clamp(value, 0.0f, 1.0f); lfo_.reset(std::clamp(value, 0.0f, 1.0f)); break;
        case spec::ParamId::lfo_pw: pw_ = std::clamp(value, 0.05f, 0.95f); break;
        default: break;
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
        const bool resetRising = resetSig > 0.5f && prevReset_ <= 0.5f;
        if (resetRising) { lfo_.resetPhase(); pwPhase_ = 0.0f; }
        prevReset_ = resetSig;
        float val = 0.0f;
        if (waveform_ == 3) // cuadrada con ancho de pulso; no requiere memoria dinamica
        {
            const float pwCv = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
            const float pulseWidth = std::clamp(pw_ + pwCv * 0.5f, 0.02f, 0.98f);
            float phaseStep = rateHz_ / sampleRate_;
            if (std::abs(rateCv) > 0.0001f)
            {
                float modFreq = rateHz_ * std::pow(2.0f, rateCv * 2.0f);
                modFreq = std::clamp(modFreq, 0.001f, 100.0f);
                phaseStep = modFreq / sampleRate_;
            }
            pwPhase_ += phaseStep; pwPhase_ -= std::floor(pwPhase_); if (pwPhase_ < 0.0f) pwPhase_ = 0.0f;
            // `LFO::getNextSample` avanza antes de evaluar; la fase resultante es `pwPhase_`.
            val = (pwPhase_ < pulseWidth) ? 1.0f : -1.0f;
        }
        else val = PortBus::sanitizeSample(lfo_.getNextSample(rateCv * 2.0f));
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
    prevReset_ = false;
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

void ClockSyncModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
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
        const bool resetIn = inputs ? (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f) : false;
        const bool resetRising = resetIn && !prevReset_;
        prevPlaying_ = playing;
        prevReset_ = resetIn;
        if (startEdge || resetRising) phase_ = 0.0;

        float clk = 0.0f;
        if (playing)
        {
            const double next = phase_ + inc;
            if (next >= 1.0 || startEdge || resetRising) clk = 1.0f;
            phase_ = next - std::floor(next);
        }

        outputs[0].data[0][i] = clk;
        outputs[1].data[0][i] = startEdge ? 1.0f : 0.0f;
        outputs[2].data[0][i] = playing ? 1.0f : 0.0f;
        outputs[3].data[0][i] = bpmCv;
    }
}

} // namespace abd::axmod::dsp
