#pragma once

#include "Generated/ModuleSpecs.gen.h"

#include <algorithm>
#include <array>
#include <atomic>
#include <cmath>
#include <cstdint>

namespace abd::axmod::core {

inline constexpr std::size_t kMacroCount = 20;

[[nodiscard]] inline const spec::ParamSpec* findParamSpec(spec::ParamId id) noexcept
{
    const auto raw = static_cast<std::size_t>(id);
    if (raw == 0 || raw > spec::kParams.size()) return nullptr;
    const auto& spec = spec::kParams[raw - 1];
    return spec.id == id ? &spec : nullptr;
}

[[nodiscard]] inline float denormalizeParam(const spec::ParamSpec& p, float norm01) noexcept
{
    const float t = std::clamp(norm01, 0.0f, 1.0f);
    const float curved = (p.hasExponent && p.exponent > 0.0f) ? std::pow(t, p.exponent) : t;
    float val = p.minValue + (p.maxValue - p.minValue) * curved;
    if (p.choiceCount > 0)
    {
        val = std::round(val);
    }
    else if (p.hasStep && p.step > 0.0f)
    {
        val = std::round((val - p.minValue) / p.step) * p.step + p.minValue;
    }
    return std::clamp(val, p.minValue, p.maxValue);
}

[[nodiscard]] inline float normalizeParam(const spec::ParamSpec& p, float value) noexcept
{
    const float span = p.maxValue - p.minValue;
    if (span <= 0.0f) return 0.0f;
    const float linear = std::clamp((value - p.minValue) / span, 0.0f, 1.0f);
    return (p.hasExponent && p.exponent > 0.0f) ? std::pow(linear, 1.0f / p.exponent) : linear;
}

struct MacroBinding
{
    std::uint32_t instanceKey{0};
    std::uint16_t paramId{0};
};

class MacroTargetTable
{
public:
    void setTarget(std::size_t zeroBasedIndex, std::uint32_t instanceKey, std::uint16_t paramId) noexcept
    {
        if (zeroBasedIndex >= kMacroCount) return;
        slots_[zeroBasedIndex].instanceKey.store(instanceKey, std::memory_order_relaxed);
        slots_[zeroBasedIndex].paramId.store(paramId, std::memory_order_release);
    }

    void clearAll() noexcept
    {
        for (std::size_t i = 0; i < kMacroCount; ++i)
        {
            setTarget(i, 0, 0);
        }
    }

    [[nodiscard]] MacroBinding getTarget(std::size_t zeroBasedIndex) const noexcept
    {
        if (zeroBasedIndex >= kMacroCount) return {};
        const auto pid = slots_[zeroBasedIndex].paramId.load(std::memory_order_acquire);
        const auto key = slots_[zeroBasedIndex].instanceKey.load(std::memory_order_relaxed);
        return {key, pid};
    }

    void markDirtyUi(std::size_t zeroBasedIndex) noexcept
    {
        if (zeroBasedIndex < kMacroCount)
        {
            dirtyUiMask_.fetch_or(std::uint32_t{1} << zeroBasedIndex, std::memory_order_release);
        }
    }

    [[nodiscard]] std::uint32_t consumeDirtyUiMask() noexcept
    {
        return dirtyUiMask_.exchange(0, std::memory_order_acq_rel);
    }

private:
    struct AtomicSlot
    {
        std::atomic<std::uint32_t> instanceKey{0};
        std::atomic<std::uint16_t> paramId{0};
    };

    std::array<AtomicSlot, kMacroCount> slots_{};
    std::atomic<std::uint32_t> dirtyUiMask_{0};
};

} // namespace abd::axmod::core
