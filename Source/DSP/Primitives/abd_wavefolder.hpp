// License: BSD 3-Clause (ABDAXModular portable DSP primitive; inspired by Buchla / ELSE fold~)
#pragma once
#include <cmath>

namespace abd::dsp {

class Wavefolder {
public:
    static constexpr int kBlockSize = 16;

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
    }

    void reset() noexcept {}

    void setDrive(float driveNorm) noexcept {
        drive_ = 1.0f + clampf(driveNorm, 0.0f, 1.0f) * 7.0f;
    }

    void setParamsNormalized(float driveNorm) noexcept {
        setDrive(driveNorm);
    }

    inline float processSample(float in) noexcept {
        const float x = in * drive_;
        return fastSinHalfPi(x);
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

    // Fast triangle-wrapped sine approximation for sin(x * pi/2) without libm calls on MCU
    static inline float fastSinHalfPi(float x) noexcept {
        // Wrap x into [-2, 2] (period 4 in half-pi units). Floor via cast to int: no libm call.
        const float quarter = (x + 2.0f) * 0.25f;
        const int truncated = static_cast<int>(quarter);
        const int floored = truncated - (static_cast<float>(truncated) > quarter ? 1 : 0);
        float wrapped = x - 4.0f * static_cast<float>(floored);
        if (wrapped > 1.0f) wrapped = 2.0f - wrapped;
        else if (wrapped < -1.0f) wrapped = -2.0f - wrapped;
        const float y = wrapped * (1.5707963f - 0.6459641f * wrapped * wrapped + 0.0796926f * wrapped * wrapped * wrapped * wrapped);
        return clampf(y, -1.0f, 1.0f);
    }

    float sampleRate_ = 48000.0f;
    float drive_ = 1.0f;
};

} // namespace abd::dsp
