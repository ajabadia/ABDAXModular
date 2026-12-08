#include "Wave31AnalysisModules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void TunerModule::prepare(double sampleRate, std::uint32_t) noexcept {
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void TunerModule::reset() noexcept {
    ring_.fill(0.0f);
    writePos_ = 0;
    samplesSinceAnalysis_ = 0;
    freqHz_.store(0.0f, std::memory_order_relaxed);
    cents_.store(0.0f, std::memory_order_relaxed);
    midiNote_.store(-1, std::memory_order_relaxed);
    active_.store(false, std::memory_order_relaxed);
}

void TunerModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::tuner_ref_a4) {
        refA4_ = std::clamp(value, 415.0f, 465.0f);
    }
}

void TunerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    const float* in = (inputs != nullptr && inputs[0].data[0] != nullptr) ? inputs[0].data[0] : nullptr;
    float* out = (outputs != nullptr && outputs[0].data[0] != nullptr) ? outputs[0].data[0] : nullptr;

    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        const float x = in != nullptr ? in[i] : 0.0f;
        if (out != nullptr) out[i] = x;
        ring_[writePos_] = x;
        writePos_ = (writePos_ + 1) % kWindowSize;
    }

    samplesSinceAnalysis_ += ctx.numSamples;
    if (samplesSinceAnalysis_ >= 512) {
        samplesSinceAnalysis_ = 0;
        analyze();
    }
}

void TunerModule::analyze() noexcept {
    // Compute RMS to gate silence
    double energy = 0.0;
    for (std::size_t i = 0; i < kWindowSize; ++i) {
        const double s = ring_[i];
        energy += s * s;
    }
    const double rms = std::sqrt(energy / static_cast<double>(kWindowSize));
    if (rms < 0.002) {
        active_.store(false, std::memory_order_relaxed);
        return;
    }

    // Normalized autocorrelation pitch detection (lag range ~27.5 Hz to ~2000 Hz)
    const std::size_t minLag = std::max<std::size_t>(16, static_cast<std::size_t>(sampleRate_ / 2000.0));
    const std::size_t maxLag = std::min<std::size_t>(kWindowSize / 2 - 2, static_cast<std::size_t>(sampleRate_ / 27.5));
    if (minLag >= maxLag) {
        active_.store(false, std::memory_order_relaxed);
        return;
    }

    std::size_t bestLag = 0;
    double bestCorr = -1.0;
    const std::size_t half = kWindowSize / 2;

    for (std::size_t lag = minLag; lag <= maxLag; ++lag) {
        double num = 0.0;
        double denA = 0.0;
        double denB = 0.0;
        for (std::size_t i = 0; i < half; ++i) {
            const double a = ring_[(writePos_ + i) % kWindowSize];
            const double b = ring_[(writePos_ + i + lag) % kWindowSize];
            num += a * b;
            denA += a * a;
            denB += b * b;
        }
        const double denom = std::sqrt(denA * denB) + 1e-12;
        const double corr = num / denom;
        if (corr > bestCorr) {
            bestCorr = corr;
            bestLag = lag;
        }
    }

    if (bestCorr < 0.7 || bestLag == 0) {
        active_.store(false, std::memory_order_relaxed);
        return;
    }

    const double freq = sampleRate_ / static_cast<double>(bestLag);
    const double midiFloat = 69.0 + 12.0 * std::log2(freq / static_cast<double>(refA4_));
    const int midi = static_cast<int>(std::lround(midiFloat));
    const double cents = (midiFloat - static_cast<double>(midi)) * 100.0;

    freqHz_.store(static_cast<float>(freq), std::memory_order_relaxed);
    midiNote_.store(midi, std::memory_order_relaxed);
    cents_.store(static_cast<float>(cents), std::memory_order_relaxed);
    active_.store(true, std::memory_order_relaxed);
}

TunerTelemetry TunerModule::readTelemetry() const noexcept {
    TunerTelemetry t;
    t.freqHz = freqHz_.load(std::memory_order_relaxed);
    t.cents = cents_.load(std::memory_order_relaxed);
    t.midiNote = midiNote_.load(std::memory_order_relaxed);
    t.active = active_.load(std::memory_order_relaxed);
    return t;
}

void CvMeterModule::prepare(double sampleRate, std::uint32_t) noexcept {
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}

void CvMeterModule::reset() noexcept {
    currentV_.store(0.0f, std::memory_order_relaxed);
    minV_.store(0.0f, std::memory_order_relaxed);
    maxV_.store(0.0f, std::memory_order_relaxed);
    peakToPeakV_.store(0.0f, std::memory_order_relaxed);
    blockMin_ = 0.0f;
    blockMax_ = 0.0f;
    decayCounter_ = 0;
}

void CvMeterModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::cv_meter_mode) {
        mode_.store(value >= 0.5f ? 1 : 0, std::memory_order_relaxed);
    }
}

void CvMeterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    const float* in = (inputs != nullptr && inputs[0].data[0] != nullptr) ? inputs[0].data[0] : nullptr;
    float* out = (outputs != nullptr && outputs[0].data[0] != nullptr) ? outputs[0].data[0] : nullptr;

    float last = 0.0f;
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        const float x = in != nullptr ? in[i] : 0.0f;
        if (out != nullptr) out[i] = x;
        last = x;
        if (x < blockMin_) blockMin_ = x;
        if (x > blockMax_) blockMax_ = x;
    }

    currentV_.store(last, std::memory_order_relaxed);
    minV_.store(blockMin_, std::memory_order_relaxed);
    maxV_.store(blockMax_, std::memory_order_relaxed);
    peakToPeakV_.store(blockMax_ - blockMin_, std::memory_order_relaxed);

    decayCounter_ += ctx.numSamples;
    if (decayCounter_ >= static_cast<std::uint32_t>(sampleRate_ * 0.5)) {
        decayCounter_ = 0;
        blockMin_ = last;
        blockMax_ = last;
    }
}

CvMeterTelemetry CvMeterModule::readTelemetry() const noexcept {
    CvMeterTelemetry t;
    t.currentV = currentV_.load(std::memory_order_relaxed);
    t.minV = minV_.load(std::memory_order_relaxed);
    t.maxV = maxV_.load(std::memory_order_relaxed);
    t.peakToPeakV = peakToPeakV_.load(std::memory_order_relaxed);
    t.mode = mode_.load(std::memory_order_relaxed);
    return t;
}

void DualScopeModule::prepare(double, std::uint32_t) noexcept { reset(); }
void DualScopeModule::reset() noexcept {
    ringA_.fill(0.0f);
    ringB_.fill(0.0f);
    writePos_.store(0, std::memory_order_relaxed);
}
void DualScopeModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::dual_scope_mode) mode_.store(value >= 0.5f ? 1 : 0, std::memory_order_relaxed);
    else if (param == spec::ParamId::dual_scope_gain) gain_.store(std::clamp(value, 0.25f, 4.0f), std::memory_order_relaxed);
}
void DualScopeModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    const float* inA = (inputs != nullptr && inputs[0].data[0] != nullptr) ? inputs[0].data[0] : nullptr;
    const float* inB = (inputs != nullptr && inputs[1].data[0] != nullptr) ? inputs[1].data[0] : nullptr;
    float* outA = (outputs != nullptr && outputs[0].data[0] != nullptr) ? outputs[0].data[0] : nullptr;
    float* outB = (outputs != nullptr && outputs[1].data[0] != nullptr) ? outputs[1].data[0] : nullptr;
    std::size_t pos = writePos_.load(std::memory_order_relaxed);
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        const float a = inA != nullptr ? inA[i] : 0.0f;
        const float b = inB != nullptr ? inB[i] : 0.0f;
        if (outA != nullptr) outA[i] = a;
        if (outB != nullptr) outB[i] = b;
        ringA_[pos] = a;
        ringB_[pos] = b;
        pos = (pos + 1) % kRingSize;
    }
    writePos_.store(pos, std::memory_order_release);
}
std::size_t DualScopeModule::readDualScope(float* dstA, float* dstB, std::size_t maxSamples, int& outMode, float& outGain) const noexcept {
    outMode = mode_.load(std::memory_order_relaxed);
    outGain = gain_.load(std::memory_order_relaxed);
    const std::size_t n = std::min(maxSamples, kRingSize);
    const std::size_t pos = writePos_.load(std::memory_order_acquire);
    const std::size_t start = (pos + kRingSize - n) % kRingSize;
    for (std::size_t i = 0; i < n; ++i) {
        const std::size_t idx = (start + i) % kRingSize;
        if (dstA != nullptr) dstA[i] = ringA_[idx];
        if (dstB != nullptr) dstB[i] = ringB_[idx];
    }
    return n;
}

void FftAnalyzerModule::prepare(double, std::uint32_t) noexcept { reset(); }
void FftAnalyzerModule::reset() noexcept {
    ring_.fill(0.0f);
    writePos_.store(0, std::memory_order_relaxed);
}
void FftAnalyzerModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::fft_analyzer_gain) gain_.store(std::clamp(value, 0.25f, 4.0f), std::memory_order_relaxed);
}
void FftAnalyzerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    const float* in = (inputs != nullptr && inputs[0].data[0] != nullptr) ? inputs[0].data[0] : nullptr;
    float* out = (outputs != nullptr && outputs[0].data[0] != nullptr) ? outputs[0].data[0] : nullptr;
    std::size_t pos = writePos_.load(std::memory_order_relaxed);
    for (std::uint32_t i = 0; i < ctx.numSamples; ++i) {
        const float x = in != nullptr ? in[i] : 0.0f;
        if (out != nullptr) out[i] = x;
        ring_[pos] = x;
        pos = (pos + 1) % kRingSize;
    }
    writePos_.store(pos, std::memory_order_release);
}
std::size_t FftAnalyzerModule::readFftSamples(float* dst, std::size_t maxSamples, float& outGain) const noexcept {
    outGain = gain_.load(std::memory_order_relaxed);
    const std::size_t n = std::min(maxSamples, kRingSize);
    const std::size_t pos = writePos_.load(std::memory_order_acquire);
    const std::size_t start = (pos + kRingSize - n) % kRingSize;
    for (std::size_t i = 0; i < n; ++i) {
        if (dst != nullptr) dst[i] = ring_[(start + i) % kRingSize];
    }
    return n;
}

} // namespace abd::axmod::dsp
