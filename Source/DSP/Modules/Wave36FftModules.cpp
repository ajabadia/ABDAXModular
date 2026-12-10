#include "Modules/Wave36FftModules.h"
#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp
{
namespace
{

constexpr float kTwoPi = 6.28318530717958647692f;

std::uint32_t decodeFftSize(float choiceVal) noexcept
{
    const int idx = std::clamp(static_cast<int>(std::lround(choiceVal)), 0, 3);
    return 64u << static_cast<std::uint32_t>(idx);
}

void radix2Fft(float* re, float* im, std::uint32_t n, bool inverse) noexcept
{
    for (std::uint32_t i = 1, j = 0; i < n; ++i)
    {
        std::uint32_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j)
        {
            std::swap(re[i], re[j]);
            std::swap(im[i], im[j]);
        }
    }
    const float sign = inverse ? 1.0f : -1.0f;
    for (std::uint32_t len = 2; len <= n; len <<= 1)
    {
        const float ang = sign * kTwoPi / static_cast<float>(len);
        const float wLenRe = std::cos(ang);
        const float wLenIm = std::sin(ang);
        for (std::uint32_t i = 0; i < n; i += len)
        {
            float wRe = 1.0f;
            float wIm = 0.0f;
            const std::uint32_t half = len >> 1;
            for (std::uint32_t j = 0; j < half; ++j)
            {
                const std::uint32_t u = i + j;
                const std::uint32_t v = u + half;
                const float tRe = re[v] * wRe - im[v] * wIm;
                const float tIm = re[v] * wIm + im[v] * wRe;
                re[v] = re[u] - tRe;
                im[v] = im[u] - tIm;
                re[u] += tRe;
                im[u] += tIm;
                const float nextRe = wRe * wLenRe - wIm * wLenIm;
                wIm = wRe * wLenIm + wIm * wLenRe;
                wRe = nextRe;
            }
        }
    }
}

void sanitizeFft(float* re, float* im, std::uint32_t n, float scale) noexcept
{
    for (std::uint32_t i = 0; i < n; ++i)
    {
        re[i] = PortBus::sanitizeSample(re[i] * scale);
        im[i] = PortBus::sanitizeSample(im[i] * scale);
    }
}

} // namespace

void RfftModule::prepare(double, std::uint32_t) noexcept { reset(); }
void RfftModule::reset() noexcept { pos_ = 0; inBuf_.fill(0.0f); outRe_.fill(0.0f); outIm_.fill(0.0f); }
void RfftModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::rfft_size)
    {
        const std::uint32_t next = decodeFftSize(value);
        if (next != fftSize_) { fftSize_ = next; reset(); }
    }
}
void RfftModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const std::uint32_t readIdx = pos_;
        inBuf_[pos_] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = outRe_[readIdx];
        outputs[1].data[0][i] = outIm_[readIdx];
        if (++pos_ >= fftSize_)
        {
            std::copy_n(inBuf_.data(), fftSize_, outRe_.data());
            std::fill_n(outIm_.data(), fftSize_, 0.0f);
            radix2Fft(outRe_.data(), outIm_.data(), fftSize_, false);
            sanitizeFft(outRe_.data(), outIm_.data(), fftSize_, 1.0f);
            pos_ = 0;
        }
    }
}

void RifftModule::prepare(double, std::uint32_t) noexcept { reset(); }
void RifftModule::reset() noexcept { pos_ = 0; inRe_.fill(0.0f); inIm_.fill(0.0f); outBuf_.fill(0.0f); }
void RifftModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::rifft_size)
    {
        const std::uint32_t next = decodeFftSize(value);
        if (next != fftSize_) { fftSize_ = next; reset(); }
    }
    else if (param == spec::ParamId::rifft_normalize) normalize_ = value >= 0.5f;
}
void RifftModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float scale = normalize_ ? (1.0f / static_cast<float>(fftSize_)) : 1.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const std::uint32_t readIdx = pos_;
        inRe_[pos_] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        inIm_[pos_] = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = outBuf_[readIdx];
        if (++pos_ >= fftSize_)
        {
            std::array<float, kMaxFft> tmpIm{};
            std::copy_n(inRe_.data(), fftSize_, outBuf_.data());
            std::copy_n(inIm_.data(), fftSize_, tmpIm.data());
            radix2Fft(outBuf_.data(), tmpIm.data(), fftSize_, true);
            for (std::uint32_t k = 0; k < fftSize_; ++k) outBuf_[k] = PortBus::sanitizeSample(outBuf_[k] * scale);
            pos_ = 0;
        }
    }
}

void FftComplexModule::prepare(double, std::uint32_t) noexcept { reset(); }
void FftComplexModule::reset() noexcept { pos_ = 0; inRe_.fill(0.0f); inIm_.fill(0.0f); outRe_.fill(0.0f); outIm_.fill(0.0f); }
void FftComplexModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::fft_complex_size)
    {
        const std::uint32_t next = decodeFftSize(value);
        if (next != fftSize_) { fftSize_ = next; reset(); }
    }
}
void FftComplexModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const std::uint32_t readIdx = pos_;
        inRe_[pos_] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        inIm_[pos_] = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = outRe_[readIdx];
        outputs[1].data[0][i] = outIm_[readIdx];
        if (++pos_ >= fftSize_)
        {
            std::copy_n(inRe_.data(), fftSize_, outRe_.data());
            std::copy_n(inIm_.data(), fftSize_, outIm_.data());
            radix2Fft(outRe_.data(), outIm_.data(), fftSize_, false);
            sanitizeFft(outRe_.data(), outIm_.data(), fftSize_, 1.0f);
            pos_ = 0;
        }
    }
}

void IfftComplexModule::prepare(double, std::uint32_t) noexcept { reset(); }
void IfftComplexModule::reset() noexcept { pos_ = 0; inRe_.fill(0.0f); inIm_.fill(0.0f); outRe_.fill(0.0f); outIm_.fill(0.0f); }
void IfftComplexModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::ifft_complex_size)
    {
        const std::uint32_t next = decodeFftSize(value);
        if (next != fftSize_) { fftSize_ = next; reset(); }
    }
    else if (param == spec::ParamId::ifft_complex_normalize) normalize_ = value >= 0.5f;
}
void IfftComplexModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    const float scale = normalize_ ? (1.0f / static_cast<float>(fftSize_)) : 1.0f;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const std::uint32_t readIdx = pos_;
        inRe_[pos_] = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        inIm_[pos_] = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        outputs[0].data[0][i] = outRe_[readIdx];
        outputs[1].data[0][i] = outIm_[readIdx];
        if (++pos_ >= fftSize_)
        {
            std::copy_n(inRe_.data(), fftSize_, outRe_.data());
            std::copy_n(inIm_.data(), fftSize_, outIm_.data());
            radix2Fft(outRe_.data(), outIm_.data(), fftSize_, true);
            sanitizeFft(outRe_.data(), outIm_.data(), fftSize_, scale);
            pos_ = 0;
        }
    }
}

void FftFilterModule::prepare(double, std::uint32_t) noexcept
{
    for (std::uint32_t i = 0; i < kFftSize; ++i)
        hann_[i] = 0.5f * (1.0f - std::cos(kTwoPi * static_cast<float>(i) / static_cast<float>(kFftSize)));
    reset();
}
void FftFilterModule::reset() noexcept { hopPos_ = 0; inRing_.fill(0.0f); outAccum_.fill(0.0f); fftRe_.fill(0.0f); fftIm_.fill(0.0f); }
void FftFilterModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::fft_filter_mode) mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 3);
    else if (param == spec::ParamId::fft_filter_cutoff) cutoff_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::fft_filter_width) width_ = std::clamp(value, 0.05f, 1.0f);
    else if (param == spec::ParamId::fft_filter_tilt) tilt_ = std::clamp(value, -1.0f, 1.0f);
    else if (param == spec::ParamId::fft_filter_mix) mix_ = std::clamp(value, 0.0f, 1.0f);
}
void FftFilterModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    const float invNorm = 1.0f / static_cast<float>(kFftSize);
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float dry = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float cutCv = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) * 0.2f : 0.0f;
        const float tiltCv = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) * 0.2f : 0.0f;
        inRing_[kHop + hopPos_] = dry;
        const float wet = outAccum_[hopPos_];
        outputs[0].data[0][i] = PortBus::sanitizeSample(dry + mix_ * (wet - dry));
        if (++hopPos_ >= kHop)
        {
            for (std::uint32_t k = 0; k < kFftSize; ++k) { fftRe_[k] = inRing_[k] * hann_[k]; fftIm_[k] = 0.0f; }
            radix2Fft(fftRe_.data(), fftIm_.data(), kFftSize, false);
            const float cut = std::clamp(cutoff_ + cutCv, 0.02f, 0.98f);
            const float halfW = 0.5f * width_;
            const float tlt = std::clamp(tilt_ + tiltCv, -1.0f, 1.0f);
            const std::uint32_t half = kFftSize >> 1;
            for (std::uint32_t b = 0; b <= half; ++b)
            {
                const float f = static_cast<float>(b) / static_cast<float>(half);
                float g = 1.0f;
                if (mode_ == 0) g = f <= cut ? 1.0f : std::max(0.0f, 1.0f - (f - cut) / 0.08f);
                else if (mode_ == 1) g = f >= cut ? 1.0f : std::max(0.0f, 1.0f - (cut - f) / 0.08f);
                else if (mode_ == 2) g = std::max(0.0f, 1.0f - std::abs(f - cut) / std::max(0.03f, halfW));
                else g = std::min(1.0f, std::abs(f - cut) / std::max(0.03f, halfW));
                g *= std::clamp(1.0f + tlt * (f - 0.5f) * 1.5f, 0.0f, 2.0f);
                fftRe_[b] *= g; fftIm_[b] *= g;
                if (b > 0 && b < half) { fftRe_[kFftSize - b] *= g; fftIm_[kFftSize - b] *= g; }
            }
            radix2Fft(fftRe_.data(), fftIm_.data(), kFftSize, true);
            for (std::uint32_t k = 0; k < kHop; ++k)
            {
                outAccum_[k] = outAccum_[k + kHop] + fftRe_[k] * invNorm * hann_[k];
                outAccum_[k + kHop] = fftRe_[k + kHop] * invNorm * hann_[k + kHop];
                inRing_[k] = inRing_[k + kHop];
            }
            hopPos_ = 0;
        }
    }
}

} // namespace abd::axmod::dsp
