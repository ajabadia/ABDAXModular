// License: BSD 3-Clause (ABDShared portable DSP primitive; Asymmetric Analog Overdrive)
#pragma once
#include <cmath>

namespace abd::dsp {

class AnalogOverdrive {
public:
    static constexpr int kBlockSize = 16;
    static constexpr float kPi = 3.14159265358979323846f;

    void prepare(float sampleRate = 48000.0f) noexcept {
        sampleRate_ = sampleRate > 1000.0f ? sampleRate : 48000.0f;
        reset();
    }

    void reset() noexcept { toneState_ = 0.0f; }

    void setDrive(float v) noexcept { drive_ = clampf(v, 0.0f, 1.0f); }
    void setMix(float v) noexcept { mix_ = clampf(v, 0.0f, 1.0f); }
    void setSymmetry(float v) noexcept { symmetry_ = clampf(v, 0.0f, 1.0f); }
    void setTone(float v) noexcept { tone_ = clampf(v, 0.0f, 1.0f); }

    inline float processSample(float in) noexcept {
        const float safeIn = std::isfinite(in) ? in : 0.0f;
        const float bias = (symmetry_ - 0.5f) * 0.6f;
        const float gain = 1.0f + drive_ * 28.0f;
        const float dc = std::tanh(bias * gain);
        const float hz = clampf(200.0f * std::exp2(tone_ * 6.5f), 1.0f, sampleRate_ * 0.45f);
        const float toneCoeff = 1.0f - std::exp(-2.0f * kPi * hz / sampleRate_);
        const float shaped = std::tanh((safeIn + bias) * gain) - dc;
        toneState_ += toneCoeff * (shaped - toneState_);
        return clampf(safeIn + (toneState_ - safeIn) * mix_, -1.0f, 1.0f);
    }

private:
    static constexpr inline float clampf(float v, float lo, float hi) noexcept { return v < lo ? lo : (v > hi ? hi : v); }
    float sampleRate_ = 48000.0f;
    float drive_ = 0.5f, mix_ = 1.0f, symmetry_ = 0.5f, tone_ = 0.7f;
    float toneState_ = 0.0f;
};

} // namespace abd::dsp
