#include "Modules/Wave1Modules.h"
#include "Core/Polyphony.h"
#include "Modules/Wave2Modules.h"
#include "Modules/Wave6Modules.h"
#include "Modules/Wave3457Modules.h"
#include "Modules/Wave3Modules.h"
#include "Modules/Wave5Modules.h"
#include "Modules/Wave7Modules.h"
#include "Modules/Wave8Modules.h"
#include "Modules/Wave9Modules.h"
#include "Modules/UtilityModules.h"
#include "Modules/PortModules.h"
#include "Modules/KsolotiModules.h"
#include "Modules/Wave10Modules.h"
#include "Modules/Wave11Modules.h"
#include "Modules/Wave12Modules.h"
#include "Modules/Wave13Modules.h"
#include "Modules/Wave14Modules.h"
#include "Modules/Wave15KsolotiModules.h"
#include "Modules/Wave16KsolotiModules.h"
#include "Modules/Wave17KsolotiModules.h"
#include "Modules/Wave18KsolotiModules.h"
#include "Modules/Wave19KsolotiModules.h"
#include "Modules/Wave20KsolotiModules.h"
#include "Modules/Wave21KsolotiModules.h"
#include "Modules/Wave22KsolotiModules.h"
#include "Modules/Wave23Modules.h"
#include "Modules/Wave24Modules.h"
#include "Modules/Wave25Modules.h"
#include "Modules/Wave26KsolotiModules.h"
#include "Modules/Wave27Modules.h"
#include "Modules/Wave27MutableModules.h"
#include "Modules/BrdsPortModules.h"
#include "Modules/CldsModule.h"
#include "Modules/Wave39PortableModules.h"
#include "Modules/Wave28MutableModules.h"
#include "Modules/Wave29PolyModules.h"
#include "Modules/Wave30UserSamplerModule.h"
#include "Modules/Wave31AnalysisModules.h"
#include "Modules/Wave32CreativeModules.h"
#include "Modules/Wave33MutableModules.h"
#include "Modules/Wave34MutableModules.h"
#include "Modules/Wave35PoleZeroModules.h"
#include "Modules/Wave36FftModules.h"
#include "Modules/Wave37PdDspModules.h"
#include "Modules/Wave38MutableModules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void VcaModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    gainSmoother_.reset(sampleRate, 0.005);
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void VcaModule::reset() noexcept
{
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void VcaModule::setParam(spec::ParamId param, float value) noexcept
{
    switch (param)
    {
        case spec::ParamId::vca_gain:
            gain_ = std::clamp(value, 0.0f, 1.0f);
            gainSmoother_.setTargetValue(gain_);
            break;
        case spec::ParamId::vca_cv_amount:
            cvAmount_ = std::clamp(value, 0.0f, 1.0f);
            break;
        case spec::ParamId::vca_curve:
            curve_ = (value >= 0.5f) ? 1 : 0;
            break;
        default:
            break;
    }
}

void VcaModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float g = gainSmoother_.getNextValue();
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            const float inSig = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            const float cv = inputs ? std::clamp(readVoiceSample(inputs[1], channel, i), 0.0f, 1.0f) : 1.0f;
            const float envMod = (1.0f - cvAmount_) + cvAmount_ * cv;
            const float total = std::clamp(g * envMod, 0.0f, 1.0f);
            const float curved = (curve_ == 1) ? (total * total) : total;
            outputs[0].data[channel][i] = inSig * curved;
        }
    }
}

void MixerModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    for (int i = 0; i < 4; ++i)
    {
        smoothers_[i].reset(sampleRate, 0.005);
        smoothers_[i].setCurrentAndTargetValue(gains_[i]);
    }
    smoothers_[4].reset(sampleRate, 0.005);
    smoothers_[4].setCurrentAndTargetValue(master_);
    const double coeff = 1.0 - (6.283185307179586 * 5.0 / std::max(1000.0, sampleRate));
    dcR_ = static_cast<float>(std::clamp(coeff, 0.9, 0.99995));
    reset();
}

void MixerModule::reset() noexcept
{
    dcXPrev_.fill(0.0f);
    dcYPrev_.fill(0.0f);
}

void MixerModule::setParam(spec::ParamId param, float value) noexcept
{
    const float clamped = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::mixer_gain_1: gains_[0] = clamped; smoothers_[0].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_2: gains_[1] = clamped; smoothers_[1].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_3: gains_[2] = clamped; smoothers_[2].setTargetValue(clamped); break;
        case spec::ParamId::mixer_gain_4: gains_[3] = clamped; smoothers_[3].setTargetValue(clamped); break;
        case spec::ParamId::mixer_master: master_ = clamped; smoothers_[4].setTargetValue(clamped); break;
        case spec::ParamId::mixer_dc_coupling: dcCoupled_ = (value >= 0.5f); break;
        default: break;
    }
}

void MixerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 4);
    setOutputChannels(outputs, 1, channels);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        float channelGain[4]{};
        for (int ch = 0; ch < 4; ++ch) channelGain[ch] = smoothers_[ch].getNextValue();
        const float masterGain = smoothers_[4].getNextValue();

        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            float sum = 0.0f;
            for (int ch = 0; ch < 4; ++ch)
            {
                const float inVal = inputs ? readVoiceSample(inputs[ch], channel, i) : 0.0f;
                sum += inVal * channelGain[ch];
            }
            float out = sum * masterGain;
            if (!dcCoupled_)
            {
                const float y = out - dcXPrev_[channel] + dcR_ * dcYPrev_[channel];
                dcXPrev_[channel] = out;
                dcYPrev_[channel] = PortBus::sanitizeSample(y);
                out = dcYPrev_[channel];
            }
            outputs[0].data[channel][i] = out;
        }
    }
}

void VuScopeModule::prepare(double, std::uint32_t) noexcept { reset(); }

void VuScopeModule::reset() noexcept
{
    writeIdx_.store(0, std::memory_order_relaxed);
    readIdx_.store(0, std::memory_order_relaxed);
    lastRms_.store(0.0f, std::memory_order_relaxed);
    clipped_.store(false, std::memory_order_relaxed);
}

void VuScopeModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::vu_scope_gain) gain_ = std::clamp(value, 0.1f, 4.0f);
}

void VuScopeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 1);
    setOutputChannels(outputs, 1, channels);
    const float mixScale = 1.0f / std::sqrt(static_cast<float>(channels));

    float sumSq = 0.0f;
    bool hitClip = false;
    std::size_t w = writeIdx_.load(std::memory_order_relaxed);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        float mixed = 0.0f;
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            const float x = inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            outputs[0].data[channel][i] = x;
            mixed += x;
        }
        mixed *= mixScale;

        const float scaled = mixed * gain_;
        sumSq += scaled * scaled;
        if (std::abs(scaled) > 1.0f) hitClip = true;
        ring_[w & kScopeRingMask] = scaled;
        ++w;
    }

    writeIdx_.store(w, std::memory_order_release);
    if (n > 0) lastRms_.store(std::sqrt(sumSq / static_cast<float>(n)), std::memory_order_relaxed);
    clipped_.store(hitClip, std::memory_order_relaxed);
}

std::size_t VuScopeModule::readScope(float* dst, std::size_t maxSamples) noexcept
{
    if (!dst || maxSamples == 0) return 0;
    std::size_t r = readIdx_.load(std::memory_order_relaxed);
    const std::size_t w = writeIdx_.load(std::memory_order_acquire);
    if ((w - r) > kScopeRingCap) r = w - kScopeRingCap;
    const std::size_t count = std::min(maxSamples, w - r);
    for (std::size_t i = 0; i < count; ++i)
    {
        dst[i] = ring_[(r + i) & kScopeRingMask];
    }
    readIdx_.store(r + count, std::memory_order_release);
    return count;
}

void AudioInModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    gainSmoother_.reset(sampleRate, 0.005);
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void AudioInModule::reset() noexcept { gainSmoother_.setCurrentAndTargetValue(gain_); }

void AudioInModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_in_gain)
    {
        gain_ = std::clamp(value, 0.0f, 2.0f);
        gainSmoother_.setTargetValue(gain_);
    }
}

void AudioInModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float g = gainSmoother_.getNextValue();
        outputs[0].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) * g : 0.0f;
        outputs[1].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) * g : 0.0f;
    }
}

void AudioOutModule::prepare(double sampleRate, std::uint32_t) noexcept
{
    levelSmoother_.reset(sampleRate, 0.005);
    levelSmoother_.setCurrentAndTargetValue(level_);
}

void AudioOutModule::reset() noexcept { levelSmoother_.setCurrentAndTargetValue(level_); }

void AudioOutModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_out_level)
    {
        level_ = std::clamp(value, 0.0f, 1.0f);
        levelSmoother_.setTargetValue(level_);
    }
    else if (param == spec::ParamId::audio_out_pan)
    {
        pan_ = std::clamp(value, -1.0f, 1.0f);
    }
}

void AudioOutModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 2);
    const float mixScale = 1.0f / std::sqrt(static_cast<float>(channels));
    const float panL = std::clamp(1.0f - std::max(0.0f, pan_), 0.0f, 1.0f);
    const float panR = std::clamp(1.0f + std::min(0.0f, pan_), 0.0f, 1.0f);
    setOutputChannels(outputs, 2, 1);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float lvl = levelSmoother_.getNextValue();
        float inL = 0.0f;
        float inR = 0.0f;
        for (std::uint32_t channel = 0; channel < channels; ++channel)
        {
            inL += inputs ? readVoiceSample(inputs[0], channel, i) : 0.0f;
            inR += inputs ? readVoiceSample(inputs[1], channel, i) : 0.0f;
        }
        outputs[0].data[0][i] = inL * mixScale * lvl * panL;
        outputs[1].data[0][i] = inR * mixScale * lvl * panR;
    }
}

void AudioIn8Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    gainSmoother_.reset(sampleRate, 0.005);
    gainSmoother_.setCurrentAndTargetValue(gain_);
}

void AudioIn8Module::reset() noexcept { gainSmoother_.setCurrentAndTargetValue(gain_); }

void AudioIn8Module::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_in_8_gain)
    {
        gain_ = std::clamp(value, 0.0f, 2.0f);
        gainSmoother_.setTargetValue(gain_);
    }
}

void AudioIn8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    setOutputChannels(outputs, 8, 1);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float g = gainSmoother_.getNextValue();
        for (std::uint32_t ch = 0; ch < 8; ++ch)
        {
            outputs[ch].data[0][i] = inputs ? PortBus::sanitizeSample(inputs[ch].data[0][i]) * g : 0.0f;
        }
    }
}

void AudioOut8Module::prepare(double sampleRate, std::uint32_t) noexcept
{
    levelSmoother_.reset(sampleRate, 0.005);
    levelSmoother_.setCurrentAndTargetValue(level_);
}

void AudioOut8Module::reset() noexcept { levelSmoother_.setCurrentAndTargetValue(level_); }

void AudioOut8Module::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::audio_out_8_level)
    {
        level_ = std::clamp(value, 0.0f, 1.0f);
        levelSmoother_.setTargetValue(level_);
    }
    else if (param == spec::ParamId::audio_out_8_limiter)
    {
        limiter_ = value >= 0.5f;
    }
}

void AudioOut8Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const std::uint32_t channels = polyVoiceCount(inputs, 8);
    const float mixScale = 1.0f / std::sqrt(static_cast<float>(channels));
    setOutputChannels(outputs, 8, 1);

    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float lvl = levelSmoother_.getNextValue();
        for (std::uint32_t port = 0; port < 8; ++port)
        {
            float sum = 0.0f;
            for (std::uint32_t channel = 0; channel < channels; ++channel)
            {
                sum += inputs ? readVoiceSample(inputs[port], channel, i) : 0.0f;
            }
            const float scaled = sum * mixScale * lvl;
            outputs[port].data[0][i] = limiter_ ? std::tanh(scaled) : scaled;
        }
    }
}

std::shared_ptr<IModuleDsp> createWave1Module(spec::ModuleId id)
{
    switch (id)
    {
        case spec::ModuleId::midi_cv: return std::make_shared<MidiCvModule>();
        case spec::ModuleId::brds_saw: return std::make_shared<BrdsSawModule>();
        case spec::ModuleId::convolution: return std::make_shared<ConvolutionModule>();
        case spec::ModuleId::vco: return std::make_shared<VcoModule>();
        case spec::ModuleId::vcf: return std::make_shared<VcfModule>();
        case spec::ModuleId::vca: return std::make_shared<VcaModule>();
        case spec::ModuleId::adsr: return std::make_shared<AdsrModule>();
        case spec::ModuleId::lfo: return std::make_shared<LfoModule>();
        case spec::ModuleId::mixer: return std::make_shared<MixerModule>();
        case spec::ModuleId::vu_scope: return std::make_shared<VuScopeModule>();
        case spec::ModuleId::audio_in: return std::make_shared<AudioInModule>();
        case spec::ModuleId::audio_in_8: return std::make_shared<AudioIn8Module>();
        case spec::ModuleId::audio_out: return std::make_shared<AudioOutModule>();
        case spec::ModuleId::audio_out_8: return std::make_shared<AudioOut8Module>();
        case spec::ModuleId::clock_sync: return std::make_shared<ClockSyncModule>();
        case spec::ModuleId::noise_sh: return std::make_shared<NoiseShModule>();
        case spec::ModuleId::attenuverter: return std::make_shared<AttenuverterModule>();
        case spec::ModuleId::slew_glide: return std::make_shared<SlewGlideModule>();
        case spec::ModuleId::quantizer: return std::make_shared<QuantizerModule>();
        case spec::ModuleId::env_follower: return std::make_shared<EnvFollowerModule>();
        case spec::ModuleId::midi_monitor: return std::make_shared<MidiMonitorModule>();
        case spec::ModuleId::math_ops: return std::make_shared<MathOpsModule>();
        case spec::ModuleId::comparator_logic: return std::make_shared<ComparatorLogicModule>();
        case spec::ModuleId::clock_divider: return std::make_shared<ClockDividerModule>();
        case spec::ModuleId::step_seq_16: return std::make_shared<StepSeq16Module>();
        case spec::ModuleId::crossfader: return std::make_shared<CrossfaderModule>();
        case spec::ModuleId::rectifier: return std::make_shared<RectifierModule>();
        case spec::ModuleId::wavefolder: return std::make_shared<WavefolderModule>();
        case spec::ModuleId::juno_vcf: return std::make_shared<JunoVcfModule>();
        case spec::ModuleId::tb303_vcf: return std::make_shared<Tb303VcfModule>();
        case spec::ModuleId::ms20_vcf: return std::make_shared<Ms20VcfModule>();
        case spec::ModuleId::env_analog: return std::make_shared<EnvAnalogModule>();
        case spec::ModuleId::lfo_analog: return std::make_shared<LfoAnalogModule>();
        case spec::ModuleId::minmg_vco: return std::make_shared<MinMgVcoModule>();
        case spec::ModuleId::sample_and_hold: return std::make_shared<SampleAndHoldModule>();
        case spec::ModuleId::analog_overdrive: return std::make_shared<AnalogOverdriveModule>();
        case spec::ModuleId::low_pass_gate: return std::make_shared<LowPassGateModule>();
        case spec::ModuleId::svf_moffatt_12db: return std::make_shared<SvfMoffatt12dbModule>();
        case spec::ModuleId::morph_osc_3340: return std::make_shared<MorphOsc3340Module>();
        case spec::ModuleId::bbd_delay_mn3207: return std::make_shared<BbdDelayMn3207Module>();
        case spec::ModuleId::pan_cv: return std::make_shared<PanCvModule>();
        case spec::ModuleId::rand_cv: return std::make_shared<RandCvModule>();
        case spec::ModuleId::stomp_drive: return std::make_shared<StompDriveModule>();
        case spec::ModuleId::edrum_kick: return std::make_shared<EdrumKickModule>();
        case spec::ModuleId::macro_osc: return std::make_shared<MacroOscModule>();
        case spec::ModuleId::ring_mod: return std::make_shared<RingModModule>();
        case spec::ModuleId::wave_shaper: return std::make_shared<WaveShaperModule>();
        case spec::ModuleId::chorus: return std::make_shared<ChorusModule>();
        case spec::ModuleId::phaser4: return std::make_shared<Phaser4Module>();
        case spec::ModuleId::reverb_fdn: return std::make_shared<ReverbFdnModule>();
        case spec::ModuleId::fair_comp: return std::make_shared<FairCompModule>();
        case spec::ModuleId::freq_shifter: return std::make_shared<FreqShifterModule>();
        case spec::ModuleId::ms2000_ensemble: return std::make_shared<Ms2000EnsembleModule>();
        case spec::ModuleId::nimbus_granular: return std::make_shared<NimbusGranularModule>();
        case spec::ModuleId::resonator: return std::make_shared<ResonatorModule>();
        case spec::ModuleId::shimmer_delay: return std::make_shared<ShimmerDelayModule>();
        case spec::ModuleId::solina_ensemble: return std::make_shared<SolinaEnsembleModule>();
        case spec::ModuleId::vocoder: return std::make_shared<VocoderModule>();
        case spec::ModuleId::drift_hub: return std::make_shared<DriftHubModule>();
        case spec::ModuleId::drj_multi_lfo: return std::make_shared<DrjMultiLfoModule>();
        case spec::ModuleId::midi_out: return std::make_shared<MidiOutModule>();
        case spec::ModuleId::tiar_selfpm: return std::make_shared<TiarSelfPmModule>();
        case spec::ModuleId::wavetable_osc: return std::make_shared<WavetableOscModule>();
        case spec::ModuleId::chorus_d: return std::make_shared<ChorusDModule>();
        case spec::ModuleId::pitch_shifter: return std::make_shared<PitchShifterModule>();
        case spec::ModuleId::spectral_delay: return std::make_shared<SpectralDelayModule>();
        case spec::ModuleId::pattern_freeze: return std::make_shared<PatternFreezeModule>();
        case spec::ModuleId::midas_eq: return std::make_shared<MidasEqModule>();
        case spec::ModuleId::bitrazer_vcf: return std::make_shared<BitrazerVcfModule>();
        case spec::ModuleId::sample_player: return std::make_shared<SamplePlayerModule>();
        case spec::ModuleId::tape_delay: return std::make_shared<TapeDelayModule>();
        case spec::ModuleId::flanger: return std::make_shared<FlangerModule>();
        case spec::ModuleId::rotary_speaker: return std::make_shared<RotarySpeakerModule>();
        case spec::ModuleId::auto_pan: return std::make_shared<AutoPanModule>();
        case spec::ModuleId::noise_gate: return std::make_shared<NoiseGateModule>();
        case spec::ModuleId::cabinet_dist: return std::make_shared<CabinetDistModule>();
        case spec::ModuleId::ducking_delay: return std::make_shared<DuckingDelayModule>();
        case spec::ModuleId::env_4l4t: return std::make_shared<Env4L4tModule>();
        case spec::ModuleId::master_limiter: return std::make_shared<MasterLimiterModule>();
        case spec::ModuleId::decim_delay: return std::make_shared<DecimDelayModule>();
        case spec::ModuleId::enhancer: return std::make_shared<EnhancerModule>();
        case spec::ModuleId::combulator: return std::make_shared<CombulatorModule>();
        case spec::ModuleId::mux_4: return std::make_shared<Mux4Module>();
        case spec::ModuleId::signal_conv: return std::make_shared<SignalConvModule>();
        case spec::ModuleId::vox_osc: return std::make_shared<VoxOscModule>();
        case spec::ModuleId::dwgs_osc: return std::make_shared<DwgsOscModule>();
        case spec::ModuleId::cz_env8: return std::make_shared<CzEnv8Module>();
        case spec::ModuleId::mod_seq_16: return std::make_shared<ModSeq16Module>();
        case spec::ModuleId::supersaw: return std::make_shared<SupersawModule>();
        case spec::ModuleId::quad_sine: return std::make_shared<QuadSineModule>();
        case spec::ModuleId::schmitt_trigger: return std::make_shared<SchmittTriggerModule>();
        case spec::ModuleId::multimode_svf: return std::make_shared<MultimodeSvfModule>();
        case spec::ModuleId::sync_saw: return std::make_shared<SyncSawModule>();
        case spec::ModuleId::notch_filter: return std::make_shared<NotchFilterModule>();
        case spec::ModuleId::pink_noise: return std::make_shared<PinkNoiseModule>();
        case spec::ModuleId::lfsr_burst: return std::make_shared<LfsrBurstModule>();
        case spec::ModuleId::gate_delay: return std::make_shared<GateDelayModule>();
        case spec::ModuleId::sine_harmonics: return std::make_shared<SineHarmonicsModule>();
        case spec::ModuleId::lfsr_seq: return std::make_shared<LfsrSeqModule>();
        case spec::ModuleId::mixer_8: return std::make_shared<Mixer8Module>();
        case spec::ModuleId::demux_8: return std::make_shared<Demux8Module>();
        case spec::ModuleId::graphic_eq: return std::make_shared<GraphicEqModule>();
        case spec::ModuleId::allpass_section: return std::make_shared<AllpassSectionModule>();
        case spec::ModuleId::slew_limiter: return std::make_shared<SlewLimiterModule>();
        case spec::ModuleId::burst_gate: return std::make_shared<BurstGateModule>();
        case spec::ModuleId::step_counter: return std::make_shared<StepCounterModule>();
        case spec::ModuleId::gate_decoder: return std::make_shared<GateDecoderModule>();
        case spec::ModuleId::delta: return std::make_shared<DeltaModule>();
        case spec::ModuleId::tri_vco: return std::make_shared<TriVcoModule>();
        case spec::ModuleId::sync_square: return std::make_shared<SyncSquareModule>();
        case spec::ModuleId::loop_env: return std::make_shared<LoopEnvModule>();
        case spec::ModuleId::noise_gauss: return std::make_shared<NoiseGaussModule>();
        case spec::ModuleId::lfo_sine: return std::make_shared<LfoSineModule>();
        case spec::ModuleId::gate_and: return std::make_shared<GateAndModule>();
        case spec::ModuleId::gate_xor: return std::make_shared<GateXorModule>();
        case spec::ModuleId::toggle_ff: return std::make_shared<ToggleFfModule>();
        case spec::ModuleId::impulse: return std::make_shared<ImpulseModule>();
        case spec::ModuleId::env_ad: return std::make_shared<EnvAdModule>();
        case spec::ModuleId::env_line2: return std::make_shared<EnvLine2Module>();
        case spec::ModuleId::supersquare: return std::make_shared<SuperSquareModule>();
        case spec::ModuleId::bitcrusher: return std::make_shared<BitcrusherModule>();
        case spec::ModuleId::mux8: return std::make_shared<Mux8Module>();
        case spec::ModuleId::stereo_lp: return std::make_shared<StereoLpModule>();
        case spec::ModuleId::bandpass: return std::make_shared<BandpassModule>();
        case spec::ModuleId::highpass: return std::make_shared<HighpassModule>();
        case spec::ModuleId::para_eq: return std::make_shared<ParaEqModule>();
        case spec::ModuleId::phasor: return std::make_shared<PhasorModule>();
        case spec::ModuleId::env_ahd: return std::make_shared<EnvAhdModule>();
        case spec::ModuleId::gate_or: return std::make_shared<GateOrModule>();
        case spec::ModuleId::cv_scenes: return std::make_shared<CvScenesModule>();
        case spec::ModuleId::window_shape: return std::make_shared<WindowShapeModule>();
        case spec::ModuleId::pm_sine: return std::make_shared<PmSineModule>();
        case spec::ModuleId::note_to_hz: return std::make_shared<NoteToHzModule>();
        case spec::ModuleId::leaky_integrator: return std::make_shared<LeakyIntegratorModule>();
        case spec::ModuleId::cv_wrap: return std::make_shared<CvWrapModule>();
        case spec::ModuleId::pulse_timer: return std::make_shared<PulseTimerModule>();
        case spec::ModuleId::allpass_cv: return std::make_shared<AllpassCvModule>();
        case spec::ModuleId::polarizer: return std::make_shared<PolarizerModule>();
        case spec::ModuleId::pulse_stretch: return std::make_shared<PulseStretchModule>();
        case spec::ModuleId::hd_env: return std::make_shared<HdEnvModule>();
        case spec::ModuleId::cv_accumulator: return std::make_shared<CvAccumulatorModule>();
        case spec::ModuleId::euclidean_seq: return std::make_shared<EuclideanSeqModule>();
        case spec::ModuleId::turing_seq: return std::make_shared<TuringSeqModule>();
        case spec::ModuleId::bernoulli_gate: return std::make_shared<BernoulliGateModule>();
        case spec::ModuleId::chaos_lfo: return std::make_shared<ChaosLfoModule>();
        case spec::ModuleId::matrix_mixer_4x4: return std::make_shared<MatrixMixer4x4Module>();
        case spec::ModuleId::quad_vca: return std::make_shared<QuadVcaModule>();
        case spec::ModuleId::sub_octave: return std::make_shared<SubOctaveModule>();
        case spec::ModuleId::karplus_string: return std::make_shared<KarplusStringModule>();
        case spec::ModuleId::const_cv: return std::make_shared<ConstCvModule>();
        case spec::ModuleId::drum_synth: return std::make_shared<DrumSynthModule>();
        case spec::ModuleId::braids_macro: return std::make_shared<BraidsMacroModule>();
        case spec::ModuleId::multiladder: return std::make_shared<MultiladderModule>();
        case spec::ModuleId::physical_bar: return std::make_shared<PhysicalBarModule>();
        case spec::ModuleId::ana_kick: return std::make_shared<AnaKickModule>();
        case spec::ModuleId::clock_multiplier: return std::make_shared<ClockMultiplierModule>();
        case spec::ModuleId::precision_adder: return std::make_shared<PrecisionAdderModule>();
        case spec::ModuleId::peak_hold: return std::make_shared<PeakHoldModule>();
        case spec::ModuleId::stereo_width: return std::make_shared<StereoWidthModule>();
        case spec::ModuleId::ping_pong_delay: return std::make_shared<PingPongDelayModule>();
        case spec::ModuleId::octave_switch: return std::make_shared<OctaveSwitchModule>();
        case spec::ModuleId::triggered_buffer: return std::make_shared<TriggeredBufferModule>();
        case spec::ModuleId::ppq2resolution: return std::make_shared<Ppq2ResolutionModule>();
        case spec::ModuleId::ahd_delayed: return std::make_shared<AhdDelayedModule>();
        case spec::ModuleId::dual_multi_wave: return std::make_shared<DualMultiWaveModule>();
        case spec::ModuleId::stereo_vol: return std::make_shared<StereoVolModule>();
        case spec::ModuleId::vocal_filter: return std::make_shared<VocalFilterModule>();
        case spec::ModuleId::pattern_gen: return std::make_shared<PatternGenModule>();
        case spec::ModuleId::partial_gen: return std::make_shared<PartialGenModule>();
        case spec::ModuleId::filter_bank: return std::make_shared<FilterBankModule>();
        case spec::ModuleId::note_detect: return std::make_shared<NoteDetectModule>();
        case spec::ModuleId::keyb_split: return std::make_shared<KeybSplitModule>();
        case spec::ModuleId::brds_csaw: return std::make_shared<BrdsCsawModule>();
        case spec::ModuleId::brds_vowel: return std::make_shared<BrdsVowelModule>();
        case spec::ModuleId::brds_wavetables: return std::make_shared<BrdsWavetablesModule>();
        case spec::ModuleId::brds_blown: return std::make_shared<BrdsBlownModule>();
        case spec::ModuleId::brds_bowed: return std::make_shared<BrdsBowedModule>();
        case spec::ModuleId::brds_fluted: return std::make_shared<BrdsFlutedModule>();        case spec::ModuleId::brds_sawswarm: return std::make_shared<BrdsSawswarmModule>();
        case spec::ModuleId::brds_vosim: return std::make_shared<BrdsVosimModule>();
        case spec::ModuleId::brds_fm: return std::make_shared<BrdsFmModule>();
        case spec::ModuleId::brds_feedbackfm: return std::make_shared<BrdsFeedbackFmModule>();
        case spec::ModuleId::brds_plucked: return std::make_shared<BrdsPluckedModule>();
        case spec::ModuleId::brds_struckbell: return std::make_shared<BrdsStruckBellModule>();
        case spec::ModuleId::rngs_chorus: return std::make_shared<RngsChorusModule>();
        case spec::ModuleId::rngs_ensemble: return std::make_shared<RngsEnsembleModule>();
        case spec::ModuleId::tiar_fold: return std::make_shared<TiarFoldModule>();
        case spec::ModuleId::tiar_lphp1: return std::make_shared<TiarLphp1Module>();
        case spec::ModuleId::drj_glide_fast: return std::make_shared<DrjGlideFastModule>();
        case spec::ModuleId::drj_sin_ph_b: return std::make_shared<DrjSinPhBModule>();
        case spec::ModuleId::clds: return std::make_shared<CldsModule>();
        case spec::ModuleId::rngs_reverb: return std::make_shared<RngsReverbModule>();
        case spec::ModuleId::mi_plaits: return std::make_shared<MiPlaitsModule>();
        case spec::ModuleId::mi_marbles: return std::make_shared<MiMarblesModule>();
        case spec::ModuleId::mi_tides: return std::make_shared<MiTidesModule>();
        case spec::ModuleId::mi_warps: return std::make_shared<MiWarpsModule>();
        case spec::ModuleId::mi_ripples: return std::make_shared<MiRipplesModule>();
        case spec::ModuleId::mi_grids: return std::make_shared<MiGridsModule>();
        case spec::ModuleId::poly_merge: return std::make_shared<PolyMergeModule>();
        case spec::ModuleId::poly_split: return std::make_shared<PolySplitModule>();
        case spec::ModuleId::poly_sum: return std::make_shared<PolySumModule>();
        case spec::ModuleId::poly_spread: return std::make_shared<PolySpreadModule>();
        case spec::ModuleId::user_sampler: return std::make_shared<UserSamplerModule>();
        case spec::ModuleId::tuner: return std::make_shared<TunerModule>();
        case spec::ModuleId::cv_meter: return std::make_shared<CvMeterModule>();
        case spec::ModuleId::dual_scope: return std::make_shared<DualScopeModule>();
        case spec::ModuleId::fft_analyzer: return std::make_shared<FftAnalyzerModule>();
        case spec::ModuleId::seq_switch_1_4: return std::make_shared<SeqSwitch1To4Module>();
        case spec::ModuleId::seq_switch_4_1: return std::make_shared<SeqSwitch4To1Module>();
        case spec::ModuleId::mseg: return std::make_shared<MsegModule>();
        case spec::ModuleId::mi_stages: return std::make_shared<MiStagesModule>();
        case spec::ModuleId::mi_blades: return std::make_shared<MiBladesModule>();
        case spec::ModuleId::mi_streams: return std::make_shared<MiStreamsModule>();
        case spec::ModuleId::mi_elements: return std::make_shared<MiElementsModule>();
        case spec::ModuleId::mi_frames: return std::make_shared<MiFramesModule>();
        case spec::ModuleId::mi_edges: return std::make_shared<MiEdgesModule>();
        case spec::ModuleId::mi_peaks: return std::make_shared<MiPeaksModule>();
        case spec::ModuleId::mi_beads: return std::make_shared<MiBeadsModule>();
        case spec::ModuleId::chord_gen: return std::make_shared<ChordGenModule>();
        case spec::ModuleId::xy_pad: return std::make_shared<XyPadModule>();
        case spec::ModuleId::blank_panel: return std::make_shared<BlankPanelModule>();
        case spec::ModuleId::pole_zero: return std::make_shared<PoleZeroModule>();
        case spec::ModuleId::pole_zero_c: return std::make_shared<PoleZeroCModule>();
        case spec::ModuleId::rfft: return std::make_shared<RfftModule>();
        case spec::ModuleId::rifft: return std::make_shared<RifftModule>();
        case spec::ModuleId::fft_complex: return std::make_shared<FftComplexModule>();
        case spec::ModuleId::ifft_complex: return std::make_shared<IfftComplexModule>();
        case spec::ModuleId::fft_filter: return std::make_shared<FftFilterModule>();
        case spec::ModuleId::hilbert: return std::make_shared<HilbertModule>();
        case spec::ModuleId::complex_mod: return std::make_shared<ComplexModModule>();
        case spec::ModuleId::bonk: return std::make_shared<BonkModule>();
        case spec::ModuleId::multi_tap_delay: return std::make_shared<MultiTapDelayModule>();
        case spec::ModuleId::buttercoef3: return std::make_shared<Buttercoef3Module>();
        case spec::ModuleId::expr_audio: return std::make_shared<ExprAudioModule>();
        default: return std::make_shared<PassThruDspModule>(id);
    }
}

} // namespace abd::axmod::dsp
