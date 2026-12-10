#include "Modules/BrdsPortModules.h"
#include "Core/Polyphony.h"
#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {
namespace {
inline std::uint32_t nS(const ProcessContext& c) noexcept { return std::min<std::uint32_t>(c.numSamples, static_cast<std::uint32_t>(kSubBlockSize)); }
inline float inAt(const PortBus* in, std::uint16_t p, std::uint32_t v, std::uint32_t i) noexcept { return in ? readVoiceSample(in[p], v, i) : 0.0f; }
inline double hz(double note) noexcept { return 440.0 * std::exp2((note - 69.0) / 12.0); }
inline float n01(std::uint32_t& s) noexcept { s = s * 1664525u + 1013904223u; return static_cast<float>(s >> 8) * (1.0f / 16777216.0f); }
inline float ns(std::uint32_t& s) noexcept { return n01(s) * 2.0f - 1.0f; }
inline double wrap1(double p) noexcept { if (p >= 1.0) p -= std::floor(p); if (p < 0.0) p += std::floor(-p) + 1.0; return p; }
inline float clamp127(float v) noexcept { return std::clamp(v, 0.0f, 127.0f); }
inline float sat(float x) noexcept { return std::clamp(x, -1.0f, 1.0f); }
} // namespace

void BrdsCsawModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsCsawModule::reset() noexcept { v_.fill(Voice{}); }
void BrdsCsawModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_csaw_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_csaw_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_csaw_color) color_ = clamp127(x);
}
void BrdsCsawModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,3); setOutputChannels(out,1,ch);
    for (std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        const float shape = 0.05f + tim * 0.9f;
        for(std::uint32_t i=0;i<n;++i){ const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45, hz(note)/sr_);
            s.phase=wrap1(s.phase+inc); s.phase2=wrap1(s.phase + shape);
            const float saw1 = static_cast<float>(2.0*s.phase-1.0);
            const float saw2 = static_cast<float>(2.0*s.phase2-1.0);
            float y = saw1 + (saw2 - saw1) * col;
            s.lp += (y - s.lp) * (0.2f + (1.0f-col)*0.6f);
            out[0].data[c][i]=PortBus::sanitizeSample(sat((y*(0.4f+0.6f*col) + s.lp*(1.0f-col)*0.3f)*0.8f)); }
    }
}

void BrdsVowelModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsVowelModule::reset() noexcept { v_.fill(Voice{}); }
void BrdsVowelModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_vowel_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_vowel_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_vowel_color) color_ = clamp127(x);
}
void BrdsVowelModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,4); setOutputChannels(out,1,ch);
    static const float vowels[5][2]={{800,1150},{400,1700},{350,2200},{450,800},{300,600}};
    for(std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        const float pos = tim*4.0f; const int i0=std::min(3,(int)pos); const float fr=pos-(float)i0;
        const float f1=vowels[i0][0]+(vowels[i0+1][0]-vowels[i0][0])*fr;
        const float f2=vowels[i0][1]+(vowels[i0+1][1]-vowels[i0][1])*fr;
        const float r1=std::exp(-3.14159265f * (120.0f + col*200.0f) / static_cast<float>(sr_));
        const float r2=std::exp(-3.14159265f * (180.0f + col*260.0f) / static_cast<float>(sr_));
        const float w1=2.0f*3.14159265f*f1/static_cast<float>(sr_); const float w2=2.0f*3.14159265f*f2/static_cast<float>(sr_);
        const float a1=2.0f*r1*std::cos(w1), a2v=r1*r1, b1c=2.0f*r2*std::cos(w2), b2c=r2*r2;
        for(std::uint32_t i=0;i<n;++i){ const float sync=inAt(in,3,c,i); if(sync>0.0f && s.prevSync<=0.0f) s.phase=0.0; s.prevSync=sync;
            const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45, hz(note)/sr_); s.phase=wrap1(s.phase+inc);
            const float src = static_cast<float>(2.0*s.phase-1.0) * 0.25f;
            const float y1 = src + a1*s.y1a - a2v*s.y2a; s.y2a=s.y1a; s.y1a=y1;
            const float y2 = src + b1c*s.y1b - b2c*s.y2b; s.y2b=s.y1b; s.y1b=y2;
            out[0].data[c][i]=PortBus::sanitizeSample(sat((y1*0.7f+y2*0.5f)*0.2f)); }
    }
}

void BrdsWavetablesModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsWavetablesModule::reset() noexcept { v_.fill(Voice{}); }
void BrdsWavetablesModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_wavetables_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_wavetables_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_wavetables_color) color_ = clamp127(x);
}
void BrdsWavetablesModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,3); setOutputChannels(out,1,ch);
    for(std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        for(std::uint32_t i=0;i<n;++i){ const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45,hz(note)/sr_); s.phase=wrap1(s.phase+inc);
            const float ph=static_cast<float>(s.phase);
            const float saw=2.0f*ph-1.0f; const float sq=ph<0.5f?1.0f:-1.0f; const float tri=1.0f-4.0f*std::fabs(ph-0.5f);
            float base = saw + (sq-saw)*std::clamp(tim*2.0f,0.0f,1.0f);
            base = base + (tri-base)*std::clamp(tim*2.0f-1.0f,0.0f,1.0f);
            const float harm = std::sin(6.2831853f*ph*(1.0f+col*6.0f))*0.3f*col;
            out[0].data[c][i]=PortBus::sanitizeSample(sat(base*0.7f+harm)); }
    }
}

void BrdsBlownModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsBlownModule::reset() noexcept { for(std::uint32_t i=0;i<v_.size();++i){ v_[i]=Voice{}; v_[i].rng=0xA341316Cu+i*101u; } }
void BrdsBlownModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_blown_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_blown_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_blown_color) color_ = clamp127(x);
}
void BrdsBlownModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,4); setOutputChannels(out,1,ch);
    for(std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        for(std::uint32_t i=0;i<n;++i){ const float strike=inAt(in,3,c,i); if(strike>0.5f && s.prevStrike<=0.5f) s.env=1.0f; s.prevStrike=strike;
            s.env *= (strike>0.5f ? (0.9995f+col*0.0004f) : 0.9992f);
            const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45,hz(note)/sr_); s.phase=wrap1(s.phase+inc);
            const float breath = ns(s.rng) * (0.1f + tim*0.4f);
            const float osc = static_cast<float>(std::sin(6.283185307* s.phase));
            s.lp += (osc + breath - s.lp) * (0.05f + col*0.25f);
            out[0].data[c][i]=PortBus::sanitizeSample(sat(s.lp * s.env * (0.6f+tim*0.4f))); }
    }
}

void BrdsBowedModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsBowedModule::reset() noexcept { v_.fill(Voice{}); }
void BrdsBowedModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_bowed_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_bowed_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_bowed_color) color_ = clamp127(x);
}
void BrdsBowedModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,4); setOutputChannels(out,1,ch);
    for(std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        for(std::uint32_t i=0;i<n;++i){ const float strike=inAt(in,3,c,i); if(strike>0.5f && s.prevStrike<=0.5f) s.env=1.0f; s.prevStrike=strike;
            s.env *= (strike>0.5f ? 0.9998f : 0.9985f);
            const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45,hz(note)/sr_); s.phase=wrap1(s.phase+inc);
            const float saw = static_cast<float>(2.0*s.phase-1.0);
            const float bow = std::tanh(saw * (1.5f + tim*4.0f));
            s.lp += (bow - s.lp) * (0.1f + col*0.4f);
            out[0].data[c][i]=PortBus::sanitizeSample(sat(s.lp * s.env * 0.9f)); }
    }
}

void BrdsFlutedModule::prepare(double sr, std::uint32_t) noexcept { sr_ = sr > 1000.0 ? sr : 48000.0; reset(); }
void BrdsFlutedModule::reset() noexcept { for(std::uint32_t i=0;i<v_.size();++i){ v_[i]=Voice{}; v_[i].rng=0xC2B2AE35u+i*77u; } }
void BrdsFlutedModule::setParam(spec::ParamId p, float x) noexcept {
    if (p == spec::ParamId::brds_fluted_pitch) semi_ = std::clamp(x, -24.0f, 24.0f);
    else if (p == spec::ParamId::brds_fluted_timbre) timbre_ = clamp127(x);
    else if (p == spec::ParamId::brds_fluted_color) color_ = clamp127(x);
}
void BrdsFlutedModule::process(const ProcessContext& ctx, const PortBus* in, PortBus* out) noexcept {
    if (!out) return; const auto n=nS(ctx); const auto ch=polyVoiceCount(in,4); setOutputChannels(out,1,ch);
    for(std::uint32_t c=0;c<ch;++c){ auto& s=v_[c];
        const float tim=clamp127(timbre_ + inAt(in,1,c,0)*127.0f)/127.0f; const float col=clamp127(color_ + inAt(in,2,c,0)*127.0f)/127.0f;
        for(std::uint32_t i=0;i<n;++i){ const float strike=inAt(in,3,c,i); if(strike>0.5f && s.prevStrike<=0.5f) s.env=1.0f; s.prevStrike=strike;
            s.env *= (strike>0.5f ? 0.9997f : 0.9988f);
            const double note=60.0+semi_+inAt(in,0,c,i)*12.0; const double inc=std::min(0.45,hz(note)/sr_); s.phase=wrap1(s.phase+inc);
            const float breath = ns(s.rng) * (0.15f + tim*0.35f);
            const float osc = static_cast<float>(std::sin(6.283185307*s.phase) + 0.2*std::sin(12.5663706*s.phase)*col);
            s.lp += (osc + breath*0.3f - s.lp) * (0.08f + col*0.2f);
            out[0].data[c][i]=PortBus::sanitizeSample(sat(s.lp * s.env * 0.9f)); }
    }
}

} // namespace abd::axmod::dsp
