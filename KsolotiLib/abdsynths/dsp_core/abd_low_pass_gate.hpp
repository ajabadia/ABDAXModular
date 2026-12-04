// License: BSD 3-Clause (ABDShared portable DSP primitive; West-Coast Buchla/Vactrol Low Pass Gate)
#pragma once
#include <cmath>

namespace abd::dsp {

class LowPassGate {
public:
    static constexpr int kBlockSize = 16;
    static constexpr float kPi = 3.14159265358979323846f;

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
        reset();
    }

    void reset() noexcept { env_ = 0.0f; lp1_ = 0.0f; lp2_ = 0.0f; prevTrig_ = false; }

    void setMode(int m) noexcept { mode_ = m < 0 ? 0 : (m > 2 ? 2 : m); }
    void setAttackSeconds(float s) noexcept { attackSeconds_ = clampf(s, 0.001f, 2.0f); }
    void setReleaseSeconds(float s) noexcept { releaseSeconds_ = clampf(s, 0.001f, 4.0f); }
    void setResonance(float r) noexcept { resonance_ = clampf(r, 0.0f, 1.0f); }
    void setPing(float p) noexcept { ping_ = clampf(p, 0.0f, 1.0f); }

    inline float processSample(float in, float gate, float trig = 0.0f) noexcept {
        const float safeIn = std::isfinite(in) ? in : 0.0f;
        const bool trigHigh = (std::isfinite(trig) ? trig : 0.0f) > 0.5f;
        if (trigHigh && !prevTrig_) { const float pv = 0.25f + 0.75f * ping_; if (pv > env_) env_ = pv; }
        prevTrig_ = trigHigh;

        const float attackCoef = 1.0f - std::exp(-1.0f / (attackSeconds_ * sampleRate_));
        const float releaseCoef = std::exp(-1.0f / (releaseSeconds_ * sampleRate_));
        if ((std::isfinite(gate) ? gate : 0.0f) > 0.5f) env_ += (1.0f - env_) * attackCoef;
        else env_ *= releaseCoef;
        env_ = clampf(env_, 0.0f, 1.0f);

        const float cutoff = clampf(70.0f + 11000.0f * env_ * env_, 1.0f, sampleRate_ * 0.45f);
        const float coeff = clampf(1.0f - std::exp(-2.0f * kPi * cutoff / sampleRate_), 0.0005f, 0.98f);
        const float driven = clampf(safeIn - lp2_ * (resonance_ * 0.85f), -2.0f, 2.0f);
        lp1_ = clampf(lp1_ + coeff * (driven - lp1_), -2.0f, 2.0f);
        lp2_ = clampf(lp2_ + coeff * (lp1_ - lp2_), -2.0f, 2.0f);

        float out = lp2_;
        if (mode_ == 0) out = safeIn * env_;
        else if (mode_ == 2) out = lp2_ * env_;
        return clampf(out, -1.0f, 1.0f);
    }

private:
    static constexpr inline float clampf(float v, float lo, float hi) noexcept { return v < lo ? lo : (v > hi ? hi : v); }
    float sampleRate_ = 48000.0f;
    int mode_ = 2;
    float attackSeconds_ = 0.005f, releaseSeconds_ = 0.25f, resonance_ = 0.2f, ping_ = 0.5f;
    float env_ = 0.0f, lp1_ = 0.0f, lp2_ = 0.0f;
    bool prevTrig_ = false;
};

} // namespace abd::dsp
