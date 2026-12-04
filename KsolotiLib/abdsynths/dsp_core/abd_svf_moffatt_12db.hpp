// License: BSD 3-Clause (ABDShared portable DSP primitive; Moffatt TPT 12dB State Variable Filter)
#pragma once
#include <cmath>

namespace abd::dsp {

class SvfMoffatt12dB {
public:
    static constexpr int kBlockSize = 16;
    static constexpr float kPi = 3.14159265358979323846f;

    struct Output {
        float lp = 0.0f;
        float bp = 0.0f;
        float hp = 0.0f;
    };

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
        reset();
    }

    void reset() noexcept { ic1_ = 0.0f; ic2_ = 0.0f; }

    void setCutoffNorm(float v) noexcept { cutoffNorm_ = clampf(v, 0.0f, 1.0f); }
    void setResonance(float v) noexcept { resonance_ = clampf(v, 0.0f, 1.0f); }
    void setMode(int m) noexcept { mode_ = m < 0 ? 0 : (m > 2 ? 2 : m); }

    inline Output processSample(float in, float cutoffCv = 0.0f, float resCv = 0.0f) noexcept {
        const float safeIn = std::isfinite(in) ? in : 0.0f;
        const float baseHz = 20.0f * std::exp2(cutoffNorm_ * 10.0f);
        const float hz = clampf(baseHz * std::exp2((std::isfinite(cutoffCv) ? cutoffCv : 0.0f) * 5.0f), 20.0f, sampleRate_ * 0.45f);
        const float modeRes = (mode_ == 0) ? 1.0f : (mode_ == 1 ? 0.95f : 0.9f);
        const float res = clampf(resonance_ + (std::isfinite(resCv) ? resCv : 0.0f) * 0.3f, 0.0f, 0.98f) * modeRes;
        const float g = std::tan(kPi * hz / sampleRate_);
        const float k = 2.0f - 2.0f * res;
        const float a1 = 1.0f / (1.0f + g * (g + k));
        const float a2 = g * a1;
        const float a3 = g * a2;

        const float v3 = safeIn - ic2_;
        const float v1 = a1 * ic1_ + a2 * v3;
        const float v2 = ic2_ + a2 * ic1_ + a3 * v3;
        ic1_ = 2.0f * v1 - ic1_;
        ic2_ = 2.0f * v2 - ic2_;

        return { clampf(v2, -1.0f, 1.0f), clampf(v1, -1.0f, 1.0f), clampf(safeIn - k * v1 - v2, -1.0f, 1.0f) };
    }

private:
    static constexpr inline float clampf(float v, float lo, float hi) noexcept { return v < lo ? lo : (v > hi ? hi : v); }
    float sampleRate_ = 48000.0f;
    float cutoffNorm_ = 0.65f, resonance_ = 0.25f;
    int mode_ = 0;
    float ic1_ = 0.0f, ic2_ = 0.0f;
};

} // namespace abd::dsp
