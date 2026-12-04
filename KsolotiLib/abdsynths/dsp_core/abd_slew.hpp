// License: MIT / BSD (Inspired by ELSE 'slew~' / Serge DUSG)
#pragma once
#include <cmath>

namespace abd::dsp {

class SlewLimiter {
public:
    static constexpr int kBlockSize = 16;

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
        setParams(riseMs_, fallMs_, shape_);
    }

    void reset(float initialValue = 0.0f) noexcept {
        current_ = initialValue;
    }

    void setParams(float riseMs, float fallMs, float shape = 0.0f) noexcept {
        riseMs_ = clampf(riseMs, 0.2f, 10000.0f);
        fallMs_ = clampf(fallMs, 0.2f, 10000.0f);
        shape_ = clampf(shape, -1.0f, 1.0f);

        riseStep_ = 1000.0f / (riseMs_ * sampleRate_);
        fallStep_ = 1000.0f / (fallMs_ * sampleRate_);
    }

    // Normalized [0..1] helper for 1:1 JUCE <-> Ksoloti k-rate mapping
    void setParamsNormalized(float riseNorm, float fallNorm, float shapeNorm = 0.5f) noexcept {
        const float riseMs = 0.2f * std::pow(50000.0f, clampf(riseNorm, 0.0f, 1.0f));
        const float fallMs = 0.2f * std::pow(50000.0f, clampf(fallNorm, 0.0f, 1.0f));
        const float shape = clampf(shapeNorm, 0.0f, 1.0f) * 2.0f - 1.0f;
        setParams(riseMs, fallMs, shape);
    }

    inline float processSample(float target) noexcept {
        const float diff = target - current_;
        const float absDiff = std::fabs(diff);
        if (absDiff < 1e-7f) {
            current_ = target;
            return current_;
        }

        const bool isRising = (diff > 0.0f);
        const float baseStep = isRising ? riseStep_ : fallStep_;

        float curveFactor = 1.0f;
        if (shape_ > 0.001f) {
            const float expFactor = 0.15f + 2.5f * absDiff;
            curveFactor = 1.0f + shape_ * (expFactor - 1.0f);
        } else if (shape_ < -0.001f) {
            const float clampedDiff = absDiff < 1.0f ? absDiff : 1.0f;
            const float logFactor = 2.5f - 2.0f * clampedDiff;
            curveFactor = 1.0f + (-shape_) * (logFactor - 1.0f);
        }

        const float step = baseStep * curveFactor;
        if (isRising) {
            const float next = current_ + step;
            current_ = next < target ? next : target;
        } else {
            const float next = current_ - step;
            current_ = next > target ? next : target;
        }
        return current_;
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

    float sampleRate_ = 48000.0f;
    float current_ = 0.0f;
    float riseMs_ = 10.0f;
    float fallMs_ = 50.0f;
    float shape_ = 0.0f;
    float riseStep_ = 0.002f;
    float fallStep_ = 0.0004f;
};

} // namespace abd::dsp
