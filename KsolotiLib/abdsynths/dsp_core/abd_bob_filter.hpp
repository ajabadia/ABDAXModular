// License: BSD 3-Clause (Algorithm adapted from Pure Data Vanilla 'bob~' by Miller Puckette)
#pragma once
#include <cmath>

namespace abd::dsp {

class BobFilter {
public:
    static constexpr int kBlockSize = 16;
    static constexpr float kTwoPi = 6.28318530718f;

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
        halfStep_ = 0.5f / sampleRate_;
        reset();
    }

    void reset() noexcept {
        for (int i = 0; i < 4; ++i) {
            state_[i] = 0.0f;
        }
    }

    void setParams(float cutoffHz, float resonance, float saturation = 1.0f) noexcept {
        const float maxHz = clampf(sampleRate_ * 0.4f, 1000.0f, 18000.0f);
        const float clampedHz = clampf(cutoffHz, 20.0f, maxHz);
        omega_ = kTwoPi * clampedHz;
        res_ = clampf(resonance, 0.0f, 4.5f);
        sat_ = clampf(saturation, 0.25f, 8.0f);
        invSat_ = 1.0f / sat_;
    }

    // Normalized [0..1] helper for 1:1 JUCE <-> Ksoloti k-rate mapping
    void setParamsNormalized(float cutoffNorm, float resNorm, float satNorm = 0.2f) noexcept {
        const float hz = 20.0f * std::pow(900.0f, clampf(cutoffNorm, 0.0f, 1.0f));
        const float res = clampf(resNorm, 0.0f, 1.0f) * 4.2f;
        const float sat = 0.5f + clampf(satNorm, 0.0f, 1.0f) * 3.5f;
        setParams(hz, res, sat);
    }

    inline float processSample(float in) noexcept {
        const float h = halfStep_;
        const float halfH = 0.5f * h;
        const float sixthH = h * (1.0f / 6.0f);

        for (int step = 0; step < 2; ++step) {
            float k1[4], k2[4], k3[4], k4[4], temp[4];
            calcDerivatives(in, state_, k1);

            for (int i = 0; i < 4; ++i) temp[i] = state_[i] + halfH * k1[i];
            calcDerivatives(in, temp, k2);

            for (int i = 0; i < 4; ++i) temp[i] = state_[i] + halfH * k2[i];
            calcDerivatives(in, temp, k3);

            for (int i = 0; i < 4; ++i) temp[i] = state_[i] + h * k3[i];
            calcDerivatives(in, temp, k4);

            for (int i = 0; i < 4; ++i) {
                state_[i] += sixthH * (k1[i] + 2.0f * (k2[i] + k3[i]) + k4[i]);
                if (std::fabs(state_[i]) < 1e-15f) state_[i] = 0.0f;
            }
        }
        return state_[3];
    }

    void processBlock(const float* in, float* out, int numSamples = kBlockSize) noexcept {
        for (int i = 0; i < numSamples; ++i) {
            out[i] = processSample(in[i]);
        }
    }

private:
    static inline float clampf(float v, float lo, float hi) noexcept {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    static inline float fastTanh(float x) noexcept {
        const float x2 = clampf(x, -3.0f, 3.0f);
        const float sq = x2 * x2;
        return x2 * (27.0f + sq) / (27.0f + 9.0f * sq);
    }

    inline void calcDerivatives(float input, const float s[4], float d[4]) const noexcept {
        const float feedbackIn = input - res_ * s[3];
        const float tanhIn = fastTanh(feedbackIn * sat_) * invSat_;

        const float t0 = fastTanh(s[0] * sat_) * invSat_;
        const float t1 = fastTanh(s[1] * sat_) * invSat_;
        const float t2 = fastTanh(s[2] * sat_) * invSat_;
        const float t3 = fastTanh(s[3] * sat_) * invSat_;

        d[0] = omega_ * (tanhIn - t0);
        d[1] = omega_ * (t0 - t1);
        d[2] = omega_ * (t1 - t2);
        d[3] = omega_ * (t2 - t3);
    }

    float state_[4] = {0.0f, 0.0f, 0.0f, 0.0f};
    float sampleRate_ = 48000.0f;
    float halfStep_ = 0.5f / 48000.0f;
    float omega_ = kTwoPi * 1000.0f;
    float res_ = 0.0f;
    float sat_ = 1.0f;
    float invSat_ = 1.0f;
};

} // namespace abd::dsp
