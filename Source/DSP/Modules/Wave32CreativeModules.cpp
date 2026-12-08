#include "Wave32CreativeModules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void SeqSwitch1To4Module::prepare(double, std::uint32_t) noexcept { reset(); }
void SeqSwitch1To4Module::reset() noexcept {
    currentStep_ = 0;
    prevClk_ = false;
    prevRst_ = false;
}
void SeqSwitch1To4Module::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::seq_switch_1_4_steps)
        steps_ = std::clamp(static_cast<int>(std::lround(value)), 2, 4);
}
void SeqSwitch1To4Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    if (!outputs) return;
    const float* in = (inputs != nullptr) ? inputs[0].data[0] : nullptr;
    const float* clk = (inputs != nullptr) ? inputs[1].data[0] : nullptr;
    const float* rst = (inputs != nullptr) ? inputs[2].data[0] : nullptr;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int ch = 0; ch < 4; ++ch) outputs[ch].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i) {
        const bool r = rst != nullptr && rst[i] >= 0.5f;
        const bool c = clk != nullptr && clk[i] >= 0.5f;
        if (r && !prevRst_) currentStep_ = 0;
        else if (c && !prevClk_) currentStep_ = (currentStep_ + 1) % steps_;
        prevRst_ = r;
        prevClk_ = c;
        const float x = in != nullptr ? in[i] : 0.0f;
        for (int ch = 0; ch < 4; ++ch)
            outputs[ch].data[0][i] = (ch == currentStep_) ? x : 0.0f;
    }
}

void SeqSwitch4To1Module::prepare(double, std::uint32_t) noexcept { reset(); }
void SeqSwitch4To1Module::reset() noexcept {
    currentStep_ = 0;
    prevClk_ = false;
    prevRst_ = false;
}
void SeqSwitch4To1Module::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::seq_switch_4_1_steps)
        steps_ = std::clamp(static_cast<int>(std::lround(value)), 2, 4);
}
void SeqSwitch4To1Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    if (!outputs) return;
    const float* clk = (inputs != nullptr) ? inputs[4].data[0] : nullptr;
    const float* rst = (inputs != nullptr) ? inputs[5].data[0] : nullptr;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i) {
        const bool r = rst != nullptr && rst[i] >= 0.5f;
        const bool c = clk != nullptr && clk[i] >= 0.5f;
        if (r && !prevRst_) currentStep_ = 0;
        else if (c && !prevClk_) currentStep_ = (currentStep_ + 1) % steps_;
        prevRst_ = r;
        prevClk_ = c;
        outputs[0].data[0][i] = (inputs != nullptr) ? inputs[currentStep_].data[0][i] : 0.0f;
    }
}

void MsegModule::prepare(double sampleRate, std::uint32_t) noexcept {
    sampleRate_ = sampleRate > 1000.0 ? sampleRate : 48000.0;
    reset();
}
void MsegModule::reset() noexcept {
    phase_ = 0.0;
    active_ = false;
    prevGate_ = false;
    prevTrig_ = false;
    if (!hasCustomTable_.load(std::memory_order_relaxed)) {
        for (std::size_t i = 0; i < 128; ++i) {
            const float x = static_cast<float>(i) / 127.0f;
            table_[i] = x < 0.2f ? (x / 0.2f) : (1.0f - (x - 0.2f) / 0.8f);
        }
    }
}
void MsegModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::mseg_rate_hz) rateHz_ = std::clamp(value, 0.05f, 20.0f);
    else if (param == spec::ParamId::mseg_mode) mode_ = value >= 0.5f ? 1 : 0;
}
void MsegModule::setTable(const float* table128) noexcept {
    if (table128 == nullptr) return;
    for (std::size_t i = 0; i < 128; ++i) table_[i] = std::clamp(table128[i], 0.0f, 1.0f);
    hasCustomTable_.store(true, std::memory_order_release);
}
void MsegModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    if (!outputs) return;
    const float* gate = (inputs != nullptr) ? inputs[0].data[0] : nullptr;
    const float* trig = (inputs != nullptr) ? inputs[1].data[0] : nullptr;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    const double inc = static_cast<double>(rateHz_) / sampleRate_;
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i) {
        const bool g = gate != nullptr && gate[i] >= 0.5f;
        const bool t = trig != nullptr && trig[i] >= 0.5f;
        if ((g && !prevGate_) || (t && !prevTrig_)) {
            phase_ = 0.0;
            active_ = true;
        }
        prevGate_ = g;
        prevTrig_ = t;
        float out = 0.0f;
        if (mode_ == 1 || active_) {
            const double pos = std::clamp(phase_, 0.0, 1.0) * 127.0;
            const std::size_t idx = std::min<std::size_t>(126, static_cast<std::size_t>(pos));
            const float frac = static_cast<float>(pos - static_cast<double>(idx));
            out = table_[idx] + (table_[idx + 1] - table_[idx]) * frac;
            phase_ += inc;
            if (phase_ >= 1.0) {
                if (mode_ == 1) phase_ -= 1.0;
                else { phase_ = 1.0; active_ = false; }
            }
        }
        outputs[0].data[0][i] = out;
    }
}

void ChordGenModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::chord_gen_chord_type)
        chordType_ = std::clamp(static_cast<int>(std::lround(value)), 0, 5);
}
void ChordGenModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept {
    if (!outputs) return;
    static constexpr std::array<std::array<float, 4>, 6> kChords{{
        {0.0f, 4.0f, 7.0f, 12.0f},  // Major
        {0.0f, 3.0f, 7.0f, 12.0f},  // Minor
        {0.0f, 4.0f, 7.0f, 11.0f},  // Maj7
        {0.0f, 3.0f, 7.0f, 10.0f},  // Min7
        {0.0f, 5.0f, 7.0f, 12.0f},  // Sus4
        {0.0f, 3.0f, 6.0f, 9.0f},   // Dim
    }};
    const auto& intervals = kChords[static_cast<std::size_t>(chordType_)];
    const float* in = (inputs != nullptr) ? inputs[0].data[0] : nullptr;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 4;
    for (std::uint32_t i = 0; i < n; ++i) {
        const float root = in != nullptr ? in[i] : 0.0f;
        for (int v = 0; v < 4; ++v)
            outputs[0].data[v][i] = root + intervals[static_cast<std::size_t>(v)] / 12.0f;
    }
}

void XyPadModule::setParam(spec::ParamId param, float value) noexcept {
    if (param == spec::ParamId::xy_pad_x) x_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::xy_pad_y) y_ = std::clamp(value, 0.0f, 1.0f);
    else if (param == spec::ParamId::xy_pad_gate) gate_ = value >= 0.5f ? 1.0f : 0.0f;
}
void XyPadModule::process(const ProcessContext& ctx, const PortBus*, PortBus* outputs) noexcept {
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    outputs[2].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i) {
        outputs[0].data[0][i] = x_;
        outputs[1].data[0][i] = y_;
        outputs[2].data[0][i] = gate_;
    }
}

} // namespace abd::axmod::dsp
