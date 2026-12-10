#include "Modules/Wave39PortableModules.h"
#include "Core/Polyphony.h"
#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {
namespace {
inline std::uint32_t nS(const ProcessContext& c) noexcept { return std::min<std::uint32_t>(c.numSamples, static_cast<std::uint32_t>(kSubBlockSize)); }
inline float inAt(const PortBus* in, std::uint16_t p, std::uint32_t v, std::uint32_t i) noexcept { return in ? readVoiceSample(in[p], v, i) : 0.0f; }
inline bool gateAt(const PortBus* in, std::uint16_t p, std::uint32_t v, std::uint32_t i) noexcept { return inAt(in,p,v,i) > 0.5f; }
inline float sat(float x) noexcept { return std::clamp(x, -1.0f, 1.0f); }
inline float lerp(float a,float b,float t) noexcept { return a + (b-a)*t; }
inline float readDelay(const std::array<float,4096>& b, std::uint32_t wr, float d) {
    float rp = static_cast<float>(wr) - d; while (rp < 0.0f) rp += 4096.0f;
    const std::uint32_t i0 = static_cast<std::uint32_t>(rp) % 4096u; const std::uint32_t i1=(i0+1u)%4096u; const float fr=rp-std::floor(rp);
    return lerp(b[i0], b[i1], fr);
}
}

// rngs chorus (fx/rngs/chorus): amount/depth 0..127, stereo
void RngsChorusModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr>1000.0?sr:48000.0; reset(); }
void RngsChorusModule::reset() noexcept { dL_.fill(0.0f); dR_.fill(0.0f); wr_=0; ph_=0.0f; }
void RngsChorusModule::setParam(spec::ParamId p, float v) noexcept {
    if (p==spec::ParamId::rngs_chorus_amount) amount_=std::clamp(v,0.0f,127.0f);
    else if (p==spec::ParamId::rngs_chorus_depth) depth_=std::clamp(v,0.0f,127.0f);
}
void RngsChorusModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,2); setOutputChannels(out,2,ch);
    const float amt = amount_/127.0f; const float dep = depth_/127.0f;
    const float base = 0.008f * static_cast<float>(sr_); const float mod = 0.006f * dep * static_cast<float>(sr_);
    const float inc = (0.2f + 2.5f*dep) / static_cast<float>(sr_);
    for(std::uint32_t i=0;i<n;++i){
        const float lfoL = std::sin(6.2831853f*ph_); const float lfoR = std::sin(6.2831853f*(ph_+0.25f));
        for(std::uint32_t c=0;c<ch;++c){
            const float l=inAt(in,0,c,i), r=inAt(in,1,c,i);
            dL_[wr_]=l; dR_[wr_]=r;
            const float dl = readDelay(dL_, wr_, std::clamp(base + mod*lfoL, 1.0f, 4000.0f));
            const float dr = readDelay(dR_, wr_, std::clamp(base + mod*lfoR, 1.0f, 4000.0f));
            out[0].data[c][i]=PortBus::sanitizeSample(sat(l*(1.0f-0.5f*amt) + dl*amt));
            out[1].data[c][i]=PortBus::sanitizeSample(sat(r*(1.0f-0.5f*amt) + dr*amt));
        }
        wr_=(wr_+1u)%kBuf; ph_+=inc; if(ph_>=1.0f) ph_-=1.0f;
    }
}

// rngs ensemble (fx/rngs/ensemble): amount/depth 0..127, stereo
void RngsEnsembleModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr>1000.0?sr:48000.0; reset(); }
void RngsEnsembleModule::reset() noexcept { dL_.fill(0.0f); dR_.fill(0.0f); wr_=0; ph1_=0.0f; ph2_=0.33f; ph3_=0.66f; }
void RngsEnsembleModule::setParam(spec::ParamId p, float v) noexcept {
    if (p==spec::ParamId::rngs_ensemble_amount) amount_=std::clamp(v,0.0f,127.0f);
    else if (p==spec::ParamId::rngs_ensemble_depth) depth_=std::clamp(v,0.0f,127.0f);
}
void RngsEnsembleModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,2); setOutputChannels(out,2,ch);
    const float amt = amount_/127.0f; const float dep = depth_/127.0f;
    const float base = 0.010f * static_cast<float>(sr_); const float mod = 0.010f * dep * static_cast<float>(sr_);
    const float inc = (0.15f + 1.2f*dep) / static_cast<float>(sr_);
    for(std::uint32_t i=0;i<n;++i){
        const float l1=std::sin(6.2831853f*ph1_), l2=std::sin(6.2831853f*ph2_), l3=std::sin(6.2831853f*ph3_);
        for(std::uint32_t c=0;c<ch;++c){
            const float l=inAt(in,0,c,i), r=inAt(in,1,c,i); dL_[wr_]=l; dR_[wr_]=r;
            float wl=0.0f, wrs=0.0f;
            wl += readDelay(dL_,wr_, std::clamp(base+mod*l1,1.0f,4000.0f));
            wl += readDelay(dL_,wr_, std::clamp(base*1.3f+mod*l2,1.0f,4000.0f));
            wl += readDelay(dL_,wr_, std::clamp(base*0.7f+mod*l3,1.0f,4000.0f));
            wrs+= readDelay(dR_,wr_, std::clamp(base+mod*-l1,1.0f,4000.0f));
            wrs+= readDelay(dR_,wr_, std::clamp(base*1.3f+mod*-l2,1.0f,4000.0f));
            wrs+= readDelay(dR_,wr_, std::clamp(base*0.7f+mod*-l3,1.0f,4000.0f));
            wl*= (1.0f/3.0f); wrs*=(1.0f/3.0f);
            out[0].data[c][i]=PortBus::sanitizeSample(sat(l*(1.0f-0.5f*amt)+wl*amt));
            out[1].data[c][i]=PortBus::sanitizeSample(sat(r*(1.0f-0.5f*amt)+wrs*amt));
        }
        wr_=(wr_+1u)%kBuf; ph1_+=inc; ph2_+=inc*1.1f; ph3_+=inc*0.9f;
        if(ph1_>=1.0f) ph1_-=1.0f; if(ph2_>=1.0f) ph2_-=1.0f; if(ph3_>=1.0f) ph3_-=1.0f;
    }
}

// tiar/dist/fold
void TiarFoldModule::setParam(spec::ParamId p, float v) noexcept { if(p==spec::ParamId::tiar_fold_gain) gain_=std::clamp(v,0.0f,127.0f); }
void TiarFoldModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,1); setOutputChannels(out,1,ch);
    const float g = 1.0f + (gain_/127.0f)*12.0f;
    for(std::uint32_t c=0;c<ch;++c) for(std::uint32_t i=0;i<n;++i){
        float x = inAt(in,0,c,i) * g;
        for(int k=0;k<6 && std::abs(x)>1.0f;++k){ x = (x>1.0f) ? (2.0f-x) : (-2.0f-x); }
        out[0].data[c][i]=PortBus::sanitizeSample(sat(x));
    }
}

// tiar/filter/lphp1
void TiarLphp1Module::prepare(double sr, std::uint32_t) noexcept { sr_=sr>1000.0?sr:48000.0; reset(); }
void TiarLphp1Module::reset() noexcept { lp_.fill(0.0f); }
void TiarLphp1Module::setParam(spec::ParamId p, float v) noexcept { if(p==spec::ParamId::tiar_lphp1_pitch) pitch_=std::clamp(v,-64.0f,64.0f); }
void TiarLphp1Module::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,2); setOutputChannels(out,2,ch);
    for(std::uint32_t c=0;c<ch;++c){
        const float p = std::clamp(pitch_ + inAt(in,1,c,0)*64.0f, -64.0f, 64.0f);
        const float hz = 20.0f * std::pow(2.0f, (p + 64.0f) * (10.0f/128.0f));
        const float a = 1.0f - std::exp(-6.2831853f * std::min(hz, (float)sr_*0.45f) / static_cast<float>(sr_));
        float lp = lp_[c];
        for(std::uint32_t i=0;i<n;++i){ const float x=inAt(in,0,c,i); lp += a*(x-lp); out[0].data[c][i]=PortBus::sanitizeSample(sat(lp)); out[1].data[c][i]=PortBus::sanitizeSample(sat(x-lp)); }
        lp_[c]=lp;
    }
}

// drj/math/glide_fast
void DrjGlideFastModule::prepare(double sr, std::uint32_t) noexcept { sr_=sr>1000.0?sr:48000.0; reset(); }
void DrjGlideFastModule::reset() noexcept { cur_.fill(0.0f); }
void DrjGlideFastModule::setParam(spec::ParamId p, float v) noexcept { if(p==spec::ParamId::drj_glide_fast_time) time_=std::clamp(v,-64.0f,64.0f); }
void DrjGlideFastModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,2); setOutputChannels(out,1,ch);
    const float t = std::pow(2.0f, time_ / 12.0f);
    const float coef = std::exp(-1.0f / std::max(1.0f, t * static_cast<float>(sr_) * 0.01f));
    for(std::uint32_t c=0;c<ch;++c){ float y=cur_[c];
        for(std::uint32_t i=0;i<n;++i){ const float target=inAt(in,0,c,i); const bool en = (!in || in[1].activeChannels==0) ? true : gateAt(in,1,c,i); if(!en) y = target; else y = target + (y-target)*coef; out[0].data[c][i]=PortBus::sanitizeSample(y); }
        cur_[c]=y; }
}

// drj/lfo/phase_sine
void DrjSinPhBModule::prepare(double sr, std::uint32_t) noexcept { sr_=sr>1000.0?sr:48000.0; reset(); }
void DrjSinPhBModule::reset() noexcept { phase_.fill(0.0f); prevReset_.fill(false); }
void DrjSinPhBModule::setParam(spec::ParamId p, float v) noexcept { if(p==spec::ParamId::drj_sin_ph_b_pitch) pitch_=std::clamp(v,-64.0f,64.0f); }
void DrjSinPhBModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if(!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,3); setOutputChannels(out,1,ch);
    for(std::uint32_t c=0;c<ch;++c){ float ph=phase_[c]; bool pr=prevReset_[c];
        for(std::uint32_t i=0;i<n;++i){
            const bool rst = gateAt(in,2,c,i); if(rst && !pr) ph = 0.0f; pr=rst;
            const float p = std::clamp(pitch_ + inAt(in,0,c,i)*64.0f, -64.0f, 64.0f);
            const float hz = 0.1f * std::pow(2.0f, (p + 64.0f) * (10.0f/128.0f));
            const float phaseIn = inAt(in,1,c,i);
            float phase = ph + phaseIn*0.5f; phase -= std::floor(phase);
            out[0].data[c][i]=PortBus::sanitizeSample(std::sin(6.2831853f*phase));
            ph += hz / static_cast<float>(sr_); ph -= std::floor(ph);
        }
        phase_[c]=ph; prevReset_[c]=pr; }
}

} // namespace abd::axmod::dsp