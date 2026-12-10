#pragma once

#include "Core/IModuleDsp.h"

#include <array>
#include <atomic>
#include <cstdint>

namespace abd::axmod::dsp {

class MathOpsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::math_ops; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float divFloor_{0.01f};
    bool invertB_{false};
};

// Coeficientes Butterworth de 3 polos y 3 ceros, como la abstraccion Pd buttercoef3.
class Buttercoef3Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::buttercoef3; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;
};

// Procesador de audio por formula de texto: compila en el hilo de control y evalua en process.
class ExprAudioModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::expr_audio; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void setTextParam(spec::TextParamId param, const char* text) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    enum class Op : std::uint8_t
    {
        constant, input, input2, add, sub, mul, div, neg, sin, cos, tan, tanh, abs, exp, log, sqrt, floor,
    };
    struct Program
    {
        std::array<Op, 256> ops{};
        std::array<float, 256> values{};
        std::uint16_t size{0};
        bool valid{false};
    };
    // Publicacion segura con cuatro huecos y un contador de lectores por hueco.
    // El audio solo usa un hueco despues de marcarlo y confirmar que sigue publicado;
    // el control solo escribe un hueco no publicado y con el contador a cero. Todas las
    // operaciones son seq_cst: si el control ve cero, el lector ya termino ese hueco; si
    // el lector ve el puntero cambiado, suelta el hueco y reintenta. Asi dos ediciones
    // seguidas (o muchas) no pueden pisar lo que process esta leyendo, y con un lector
    // siempre quedan dos huecos libres para el control.
    static constexpr std::size_t kSlots = 4;
    // Tope de reintentos del audio: si el control publica sin descanso, process deja de
    // insistir y deja pasar la entrada en ese bloque.
    static constexpr int kAcquireTries = 4;
    std::array<Program, kSlots> programs_{};
    std::array<std::atomic<int>, kSlots> readers_{};
    std::atomic<const Program*> active_{nullptr};
    std::size_t publishSlot_{0};
    void compile(const char* text) noexcept;
    friend struct ExprAudioTestProbe;
};

class ComparatorLogicModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::comparator_logic; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { flipFlopQ_ = false; prevCmp_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float threshold_{0.0f};
    bool flipFlopMode_{true};
    bool flipFlopQ_{false};
    bool prevCmp_{false};
    bool prevRst_{false};
};

class ClockDividerModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::clock_divider; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { count_ = 0; prevClk_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::uint32_t count_{0};
    int maxDiv_{8};
    bool prevClk_{false};
    bool prevRst_{false};
};

class StepSeq16Module final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::step_seq_16; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override { stepIndex_ = 0; prevClk_ = false; prevRst_ = false; }
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    std::array<float, 16> steps_{};
    std::uint32_t stepIndex_{0};
    bool prevClk_{false};
    bool prevRst_{false};
};

class CrossfaderModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::crossfader; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    float amount_{0.5f};
};

class RectifierModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::rectifier; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    int mode_{0}; // 0 = Half-wave, 1 = Full-wave, 2 = Pass through
};

} // namespace abd::axmod::dsp
