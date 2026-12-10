#include "Modules/CldsModule.h"
#include "Core/Polyphony.h"
#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {
namespace {
inline std::uint32_t nS(const ProcessContext& c) noexcept { return std::min<std::uint32_t>(c.numSamples, static_cast<std::uint32_t>(kSubBlockSize)); }
inline float inAt(const PortBus* in, std::uint16_t p, std::uint32_t v, std::uint32_t i) noexcept { return in ? readVoiceSample(in[p], v, i) : 0.0f; }
inline bool gateAt(const PortBus* in, std::uint16_t p, std::uint32_t v, std::uint32_t i) noexcept { return inAt(in,p,v,i) > 0.5f; }
inline float clamp127(float x) noexcept { return std::clamp(x, 0.0f, 127.0f); }
inline float n01(std::uint32_t& s) noexcept { s = s * 1664525u + 1013904223u; return static_cast<float>(s >> 8) * (1.0f / 16777216.0f); }
inline float lerp(float a,float b,float t) noexcept { return a + (b-a)*t; }
inline float sat(float x) noexcept { return std::clamp(x, -1.0f, 1.0f); }
}

void CldsModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void CldsModule::reset() noexcept { for (std::uint32_t i=0;i<v_.size();++i){ v_[i]=Voice{}; v_[i].rng=0xA31u+i*101u; } }
void CldsModule::setParam(spec::ParamId p, float x) noexcept {
    using P = spec::ParamId;
    if (p==P::clds_position) position_=clamp127(x);
    else if (p==P::clds_size) size_=clamp127(x);
    else if (p==P::clds_pitch) pitch_=std::clamp(x,-24.0f,24.0f);
    else if (p==P::clds_density) density_=clamp127(x);
    else if (p==P::clds_texture) texture_=clamp127(x);
    else if (p==P::clds_mix) mix_=clamp127(x);
    else if (p==P::clds_spread) spread_=clamp127(x);
    else if (p==P::clds_feedback) feedback_=clamp127(x);
    else if (p==P::clds_reverb) reverb_=clamp127(x);
    else if (p==P::clds_playmode) playmode_=std::clamp(static_cast<int>(std::lround(x)),0,3);
    else if (p==P::clds_mono) mono_=x>=0.5f;
    else if (p==P::clds_lofi) lofi_=x>=0.5f;
    else if (p==P::clds_silence) silence_=x>=0.5f;
    else if (p==P::clds_bypass) bypass_=x>=0.5f;
}

void CldsModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return;
    const auto n=nS(ctx); const auto ch=polyVoiceCount(in,18); setOutputChannels(out,2,ch);
    for (std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float pos = clamp127(position_ + inAt(in,4,c,0)*127.0f)/127.0f;
        const float sizeN = clamp127(size_ + inAt(in,5,c,0)*127.0f)/127.0f;
        const float pitchCv = pitch_ + inAt(in,6,c,0)*24.0f;
        const float dens = clamp127(density_ + inAt(in,7,c,0)*127.0f)/127.0f;
        const float tex = clamp127(texture_ + inAt(in,8,c,0)*127.0f)/127.0f;
        const float mixN = clamp127(mix_ + inAt(in,9,c,0)*127.0f)/127.0f;
        const float spr = clamp127(spread_ + inAt(in,10,c,0)*127.0f)/127.0f;
        const float fb = clamp127(feedback_ + inAt(in,11,c,0)*127.0f)/127.0f;
        const float rv = clamp127(reverb_ + inAt(in,12,c,0)*127.0f)/127.0f;
        const int modeIn = static_cast<int>(std::lround(inAt(in,13,c,0)*3.0f));
        const int mode = std::clamp(playmode_ + modeIn, 0, 3);
        const bool mono = mono_ || gateAt(in,14,c,0);
        const bool lofi = lofi_ || gateAt(in,15,c,0);
        const bool silence = silence_ || gateAt(in,16,c,0);
        const bool bypass = bypass_ || gateAt(in,17,c,0);
        const float grainSize = 64.0f + sizeN * 2048.0f;
        const float baseDelay = 32.0f + pos * static_cast<float>(kBuf - 256);
        const float rate = std::pow(2.0f, pitchCv / 12.0f) * (0.5f + dens);
        for (std::uint32_t i=0;i<n;++i){
            const bool freeze = gateAt(in,2,c,i);
            const bool trig = gateAt(in,3,c,i);
            if (trig && !s.prevTrig) s.phase = n01(s.rng);
            s.prevTrig = trig;
            float inL = inAt(in,0,c,i); float inR = inAt(in,1,c,i);
            if (mono) { const float m=0.5f*(inL+inR); inL=m; inR=m; }
            if (!freeze) { s.bufL[s.wr]=inL + s.lpL*fb*0.35f; s.bufR[s.wr]=inR + s.lpR*fb*0.35f; s.wr=(s.wr+1u)%kBuf; }
            // two read heads (granular-ish)
            const float ph = s.phase; s.phase += (0.0005f + dens*0.004f) * (mode==2 ? 0.3f : 1.0f); if (s.phase>=1.0f) s.phase -= std::floor(s.phase);
            auto readBuf=[&](const std::array<float,kBuf>& b, float offset)->float{
                float d = baseDelay + offset; if (d < 1.0f) d = 1.0f; if (d > (float)kBuf-2) d = (float)kBuf-2;
                float rp = static_cast<float>(s.wr) - d; while (rp < 0) rp += (float)kBuf;
                const std::uint32_t i0 = static_cast<std::uint32_t>(rp) % kBuf; const std::uint32_t i1=(i0+1u)%kBuf; const float fr = rp - std::floor(rp);
                return lerp(b[i0], b[i1], fr);
            };
            const float o1 = ph * grainSize;
            const float o2 = std::fmod(ph + 0.5f, 1.0f) * grainSize * (0.7f + spr*0.6f);
            const float w1 = 0.5f - 0.5f*std::cos(6.2831853f*ph);
            const float w2 = 0.5f - 0.5f*std::cos(6.2831853f*std::fmod(ph+0.5f,1.0f));
            float gL = readBuf(s.bufL, o1)*w1 + readBuf(s.bufL, o2 + spr*120.0f)*w2;
            float gR = readBuf(s.bufR, o1 + spr*120.0f)*w1 + readBuf(s.bufR, o2)*w2;
            if (mode==1) { gL = readBuf(s.bufL, o1*0.2f); gR = readBuf(s.bufR, o1*0.2f); }
            else if (mode==3) { const float t = tex; gL = sat(gL*(1.0f+t*2.0f)); gR = sat(gR*(1.0f+t*2.0f)); }
            // texture as simple tilt/filter
            const float tone = 0.05f + tex*0.6f;
            s.lpL += (gL - s.lpL) * tone; s.lpR += (gR - s.lpR) * tone;
            float wetL = lerp(s.lpL, gL, 0.3f + tex*0.4f);
            float wetR = lerp(s.lpR, gR, 0.3f + tex*0.4f);
            // tiny fake reverb tail via feedback smoothing
            s.env = std::max(std::abs(wetL+wetR)*0.5f, s.env*0.995f);
            const float tail = s.env * rv * 0.15f;
            wetL = sat(wetL + tail); wetR = sat(wetR + tail);
            if (lofi) { const float q = 24.0f; wetL = std::round(wetL*q)/q; wetR = std::round(wetR*q)/q; }
            float oL = bypass ? inL : (silence ? 0.0f : lerp(inL, wetL, mixN));
            float oR = bypass ? inR : (silence ? 0.0f : lerp(inR, wetR, mixN));
            (void)rate;
            out[0].data[c][i] = PortBus::sanitizeSample(sat(oL));
            out[1].data[c][i] = PortBus::sanitizeSample(sat(oR));
        }
    }
}

} // namespace abd::axmod::dsp
