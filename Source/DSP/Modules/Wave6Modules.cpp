#include "Modules/Wave6Modules.h"

#include <algorithm>
#include <cmath>

namespace abd::axmod::dsp {

void MathOpsModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::math_ops_div_floor) divFloor_ = std::clamp(value, 0.001f, 1.0f);
    else if (param == spec::ParamId::math_ops_invert_b) invertB_ = (value >= 0.5f);
}

void MathOpsModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 6; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        if (invertB_) b = -b;
        const float safeB = (std::fabs(b) < divFloor_) ? (b < 0.0f ? -divFloor_ : divFloor_) : b;
        outputs[0].data[0][i] = std::clamp(a * b, -1.0f, 1.0f);
        outputs[1].data[0][i] = std::clamp(a / safeB, -1.0f, 1.0f);
        outputs[2].data[0][i] = std::clamp(a + b, -1.0f, 1.0f);
        outputs[3].data[0][i] = std::clamp(a - b, -1.0f, 1.0f);
        outputs[4].data[0][i] = -a;
        outputs[5].data[0][i] = -b;
    }
}

void Buttercoef3Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 6; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float freq = inputs ? std::clamp(PortBus::sanitizeSample(inputs[0].data[0][i]), 0.0f, 1.0f) : 0.0f;
        const float norm = inputs ? std::clamp(PortBus::sanitizeSample(inputs[1].data[0][i]), 0.0f, 1.0f) : 0.0f;
        // Radio por la frecuencia caracteristica; el par complejo usa el angulo fijo de pi/3.
        const float r = std::tan(freq * 1.5708f);
        const float gain = 1.0f - 2.0f * norm;
        const float denReal = 1.0f + r * r + 2.0f * r;
        const float denPair = 1.0f + r * r + r;
        const float real1 = denReal > 1.0e-6f ? (1.0f - r * r) / denReal : 0.0f;
        const float real2 = denPair > 1.0e-6f ? (1.0f - r * r) / denPair : 0.0f;
        const float imag2 = denPair > 1.0e-6f ? (r * 1.7320508f) / denPair : 0.0f;
        // Orden de salida de la abstraccion Pd: norm1, norm2, real1, real2, imag2a, imag2b.
        outputs[0].data[0][i] = std::fabs(gain - real1);
        outputs[1].data[0][i] = (gain - real2) * (gain - real2) + imag2 * imag2;
        outputs[2].data[0][i] = real1;
        outputs[3].data[0][i] = real2;
        outputs[4].data[0][i] = imag2;
        outputs[5].data[0][i] = -imag2;
    }
}

void ComparatorLogicModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::comparator_logic_threshold) threshold_ = std::clamp(value, -1.0f, 1.0f);
    else if (param == spec::ParamId::comparator_logic_flipflop_mode) flipFlopMode_ = (value >= 0.5f);
}

void ComparatorLogicModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 4; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[2].data[0][i]) > 0.5f);
        const bool cmp = (a > (b + threshold_));
        const bool aHigh = (a > 0.5f);
        const bool bHigh = (b > 0.5f);
        if (rst && !prevRst_) flipFlopQ_ = false;
        else if (cmp && !prevCmp_) flipFlopQ_ = flipFlopMode_ ? !flipFlopQ_ : true;
        prevCmp_ = cmp;
        prevRst_ = rst;
        outputs[0].data[0][i] = cmp ? 1.0f : 0.0f;
        outputs[1].data[0][i] = (aHigh && bHigh) ? 1.0f : 0.0f;
        outputs[2].data[0][i] = (aHigh != bHigh) ? 1.0f : 0.0f;
        outputs[3].data[0][i] = flipFlopQ_ ? 1.0f : 0.0f;
    }
}

void ClockDividerModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::clock_divider_div) maxDiv_ = std::clamp(static_cast<int>(std::lround(value)), 1, 16);
}

void ClockDividerModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    for (int p = 0; p < 3; ++p) outputs[p].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clk = inputs && (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f);
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[1].data[0][i]) > 0.5f);
        if (rst && !prevRst_) count_ = 0;
        else if (clk && !prevClk_) count_ = (count_ + 1u) % static_cast<std::uint32_t>(maxDiv_ * 8);
        prevClk_ = clk;
        prevRst_ = rst;
        outputs[0].data[0][i] = ((count_ & 1u) == 0u && clk) ? 1.0f : 0.0f;
        outputs[1].data[0][i] = ((count_ & 3u) == 0u && clk) ? 1.0f : 0.0f;
        outputs[2].data[0][i] = ((count_ & 7u) == 0u && clk) ? 1.0f : 0.0f;
    }
}

void StepSeq16Module::setParam(spec::ParamId param, float value) noexcept
{
    const float v = std::clamp(value, 0.0f, 1.0f);
    switch (param)
    {
        case spec::ParamId::step_seq_16_step1: steps_[0] = v; break;
        case spec::ParamId::step_seq_16_step2: steps_[1] = v; break;
        case spec::ParamId::step_seq_16_step3: steps_[2] = v; break;
        case spec::ParamId::step_seq_16_step4: steps_[3] = v; break;
        case spec::ParamId::step_seq_16_step5: steps_[4] = v; break;
        case spec::ParamId::step_seq_16_step6: steps_[5] = v; break;
        case spec::ParamId::step_seq_16_step7: steps_[6] = v; break;
        case spec::ParamId::step_seq_16_step8: steps_[7] = v; break;
        case spec::ParamId::step_seq_16_step9: steps_[8] = v; break;
        case spec::ParamId::step_seq_16_step10: steps_[9] = v; break;
        case spec::ParamId::step_seq_16_step11: steps_[10] = v; break;
        case spec::ParamId::step_seq_16_step12: steps_[11] = v; break;
        case spec::ParamId::step_seq_16_step13: steps_[12] = v; break;
        case spec::ParamId::step_seq_16_step14: steps_[13] = v; break;
        case spec::ParamId::step_seq_16_step15: steps_[14] = v; break;
        case spec::ParamId::step_seq_16_step16: steps_[15] = v; break;
        default: break;
    }
}

void StepSeq16Module::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    outputs[1].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const bool clk = inputs && (PortBus::sanitizeSample(inputs[0].data[0][i]) > 0.5f);
        const bool rst = inputs && (PortBus::sanitizeSample(inputs[1].data[0][i]) > 0.5f);
        if (rst && !prevRst_) stepIndex_ = 0;
        else if (clk && !prevClk_) stepIndex_ = (stepIndex_ + 1u) & 15u;
        prevClk_ = clk;
        prevRst_ = rst;
        outputs[0].data[0][i] = steps_[stepIndex_];
        outputs[1].data[0][i] = clk ? 1.0f : 0.0f;
    }
}

void CrossfaderModule::setParam(spec::ParamId param, float value) noexcept
{
    if (param == spec::ParamId::crossfader_amount) amount_ = std::clamp(value, 0.0f, 1.0f);
}

void CrossfaderModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float a = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float b = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        const float cv = inputs ? PortBus::sanitizeSample(inputs[2].data[0][i]) : 0.0f;
        const float mix = std::clamp(amount_ + cv, 0.0f, 1.0f);
        outputs[0].data[0][i] = a * (1.0f - mix) + b * mix;
    }
}

void RectifierModule::setParam(spec::ParamId param, float value) noexcept
{
    // 0 = Half-wave, 1 = Full-wave, 2 = Pass through (bypass), igual que el Diode del G1.
    if (param == spec::ParamId::rectifier_mode) mode_ = std::clamp(static_cast<int>(std::lround(value)), 0, 2);
}

void RectifierModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float in = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        if (mode_ == 2) outputs[0].data[0][i] = in;
        else outputs[0].data[0][i] = (mode_ == 1) ? std::fabs(in) : (in > 0.0f ? in : 0.0f);
    }
}

// ---- expr_audio: compilacion en el hilo de control, evaluacion sin heap en process ----

namespace {

constexpr int kExprStack = 32;

// Puntero al primer caracter no blanco; sirve para exigir que no sobre texto.
const char* skipTrailing(const char* s) noexcept
{
    if (s == nullptr) return nullptr;
    while (*s == ' ' || *s == '\t' || *s == '\n' || *s == '\r') ++s;
    return s;
}

} // namespace

void ExprAudioModule::prepare(double, std::uint32_t) noexcept { reset(); }

void ExprAudioModule::reset() noexcept { active_.store(nullptr, std::memory_order_release); }

void ExprAudioModule::setParam(spec::ParamId, float) noexcept {}

void ExprAudioModule::setTextParam(spec::TextParamId param, const char* text) noexcept
{
    if (param != spec::TextParamId::expr_audio_formula) return;
    compile(text);
}

void ExprAudioModule::compile(const char* text) noexcept
{
    struct Parser
    {
        const char* p{nullptr};
        Program* prog{nullptr};
        bool ok{true};

        void skip() noexcept { while (*p == ' ' || *p == '\t' || *p == '\n' || *p == '\r') ++p; }
        void emit(Op op) noexcept
        {
            if (prog->size >= prog->ops.size()) { ok = false; return; }
            prog->ops[prog->size] = op;
            prog->values[prog->size] = 0.0f;
            ++prog->size;
        }
        void emitConst(float value) noexcept
        {
            emit(Op::constant);
            if (ok) prog->values[prog->size - 1] = value;
        }
        void expression() noexcept
        {
            term();
            for (;;)
            {
                skip();
                if (*p == '+') { ++p; term(); emit(Op::add); }
                else if (*p == '-') { ++p; term(); emit(Op::sub); }
                else return;
            }
        }
        void term() noexcept
        {
            factor();
            for (;;)
            {
                skip();
                if (*p == '*') { ++p; factor(); emit(Op::mul); }
                else if (*p == '/') { ++p; factor(); emit(Op::div); }
                else return;
            }
        }
        void factor() noexcept
        {
            skip();
            if (*p == '+') { ++p; factor(); return; }
            if (*p == '-') { ++p; factor(); emit(Op::neg); return; }
            primary();
        }
        void number() noexcept
        {
            float value = 0.0f;
            bool any = false;
            while (*p >= '0' && *p <= '9') { value = value * 10.0f + static_cast<float>(*p - '0'); ++p; any = true; }
            if (*p == '.')
            {
                ++p;
                float scale = 0.1f;
                while (*p >= '0' && *p <= '9') { value += static_cast<float>(*p - '0') * scale; scale *= 0.1f; ++p; any = true; }
            }
            if (!any) { ok = false; return; }
            emitConst(value);
        }
        void primary() noexcept
        {
            skip();
            if (*p == '(') { ++p; expression(); skip(); if (*p == ')') ++p; else ok = false; return; }
            if (*p == '$')
            {
                // $v1/$x1 es la entrada 1 y $v2/$x2 la entrada 2.
                ++p;
                if (*p == 'v' || *p == 'V' || *p == 'x' || *p == 'X') ++p;
                emit(*p == '2' ? Op::input2 : Op::input);
                if (*p == '1' || *p == '2') ++p;
                return;
            }
            if ((*p >= '0' && *p <= '9') || *p == '.') { number(); return; }
            if ((*p >= 'a' && *p <= 'z') || (*p >= 'A' && *p <= 'Z'))
            {
                char name[8] = {};
                int len = 0;
                while (((*p >= 'a' && *p <= 'z') || (*p >= 'A' && *p <= 'Z') || (*p >= '0' && *p <= '9') || *p == '_') && len < 7)
                    name[len++] = static_cast<char>((*p >= 'A' && *p <= 'Z') ? (*p - 'A' + 'a') : *p), ++p;
                skip();
                if (*p == '(')
                {
                    ++p; expression(); skip(); if (*p == ')') ++p; else { ok = false; return; }
                    if (len == 3 && name[0] == 's' && name[1] == 'i' && name[2] == 'n') emit(Op::sin);
                    else if (len == 3 && name[0] == 'c' && name[1] == 'o' && name[2] == 's') emit(Op::cos);
                    else if (len == 3 && name[0] == 't' && name[1] == 'a' && name[2] == 'n') emit(Op::tan);
                    else if (len == 4 && name[0] == 't' && name[1] == 'a' && name[2] == 'n' && name[3] == 'h') emit(Op::tanh);
                    else if (len == 3 && name[0] == 'a' && name[1] == 'b' && name[2] == 's') emit(Op::abs);
                    else if (len == 3 && name[0] == 'e' && name[1] == 'x' && name[2] == 'p') emit(Op::exp);
                    else if (len == 3 && name[0] == 'l' && name[1] == 'o' && name[2] == 'g') emit(Op::log);
                    else if (len == 4 && name[0] == 's' && name[1] == 'q' && name[2] == 'r' && name[3] == 't') emit(Op::sqrt);
                    else if (len == 5 && name[0] == 'f' && name[1] == 'l' && name[2] == 'o' && name[3] == 'o' && name[4] == 'r') emit(Op::floor);
                    else ok = false;
                    return;
                }
                if (len == 2 && name[0] == 'p' && name[1] == 'i') { emitConst(3.14159265f); return; }
                if (len == 1 && name[0] == 'e') { emitConst(2.71828183f); return; }
                if (len == 1 && name[0] == 'x') { emit(Op::input); return; }
                if (len == 2 && name[0] == 'v' && name[1] == '1') { emit(Op::input); return; }
                if (len == 2 && name[0] == 'v' && name[1] == '2') { emit(Op::input2); return; }
                if (len == 2 && name[0] == 'x' && name[1] == '2') { emit(Op::input2); return; }
                if (len == 2 && name[0] == 'i' && name[1] == 'n') { emit(Op::input); return; }
                if (len == 3 && name[0] == 'i' && name[1] == 'n' && name[2] == '2') { emit(Op::input2); return; }
                ok = false;
                return;
            }
            ok = false;
        }
    };

    if (text == nullptr) text = "";
    // Hueco libre: ni es el publicado ni lo tiene un lector. Con 4 huecos y un solo
    // lector siempre hay dos candidatos, asi que este bucle elige en la primera vuelta.
    const Program* current = active_.load(std::memory_order_seq_cst);
    std::size_t slot = kSlots;
    for (std::size_t i = 0; i < kSlots && slot == kSlots; ++i)
    {
        const std::size_t candidate = (publishSlot_ + 1 + i) % kSlots;
        if (&programs_[candidate] == current) continue;
        if (readers_[candidate].load(std::memory_order_seq_cst) == 0) slot = candidate;
    }
    if (slot == kSlots) return; // sin hueco libre en este instante: se mantiene el anterior
    publishSlot_ = slot;

    Program& prog = programs_[slot];
    prog.size = 0;
    prog.valid = false;
    Parser parser{text, &prog};
    parser.expression();
    parser.skip();
    const char* rest = skipTrailing(parser.p);
    prog.valid = parser.ok && rest != nullptr && *rest == '\0' && prog.size > 0;
    active_.store(prog.valid ? &prog : nullptr, std::memory_order_seq_cst);
}

void ExprAudioModule::process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept
{
    if (!outputs) return;
    const std::uint32_t n = std::min<std::uint32_t>(ctx.numSamples, static_cast<std::uint32_t>(kSubBlockSize));
    outputs[0].activeChannels = 1;
    // Se marca el hueco antes de confirmar que sigue publicado: el control no lo pisa
    // mientras el contador sea mayor que cero. Con un tope de kAcquireTries intentos el
    // hilo de audio no puede girar sin fin si el control publica muy seguido; si se
    // agotan, prog queda nulo y la salida copia la entrada.
    const Program* prog = nullptr;
    std::size_t progSlot = kSlots;
    for (int attempt = 0; attempt < kAcquireTries; ++attempt)
    {
        const Program* candidate = active_.load(std::memory_order_seq_cst);
        if (candidate == nullptr) break;
        const auto index = static_cast<std::size_t>(candidate - programs_.data());
        readers_[index].fetch_add(1, std::memory_order_seq_cst);
        if (active_.load(std::memory_order_seq_cst) == candidate) { prog = candidate; progSlot = index; break; }
        readers_[index].fetch_sub(1, std::memory_order_seq_cst);
    }
    for (std::uint32_t i = 0; i < n; ++i)
    {
        const float x = inputs ? PortBus::sanitizeSample(inputs[0].data[0][i]) : 0.0f;
        const float x2 = inputs ? PortBus::sanitizeSample(inputs[1].data[0][i]) : 0.0f;
        float y = x;
        if (prog != nullptr && prog->valid && prog->size > 0)
        {
            float stack[kExprStack];
            int sp = 0;
            bool good = true;
            for (std::uint16_t k = 0; k < prog->size && good; ++k)
            {
                const Op op = prog->ops[k];
                if (op == Op::constant) { if (sp >= kExprStack) { good = false; break; } stack[sp++] = prog->values[k]; continue; }
                if (op == Op::input) { if (sp >= kExprStack) { good = false; break; } stack[sp++] = x; continue; }
                if (op == Op::input2) { if (sp >= kExprStack) { good = false; break; } stack[sp++] = x2; continue; }
                if (op == Op::neg) { if (sp < 1) { good = false; break; } stack[sp - 1] = -stack[sp - 1]; continue; }
                if (op == Op::add || op == Op::sub || op == Op::mul || op == Op::div)
                {
                    if (sp < 2) { good = false; break; }
                    const float b = stack[--sp];
                    float& lhs = stack[sp - 1];
                    if (op == Op::add) lhs += b;
                    else if (op == Op::sub) lhs -= b;
                    else if (op == Op::mul) lhs *= b;
                    else lhs = std::fabs(b) < 1.0e-12f ? 0.0f : lhs / b;
                    continue;
                }
                if (sp < 1) { good = false; break; }
                float& a = stack[sp - 1];
                switch (op)
                {
                    case Op::sin: a = std::sin(a); break;
                    case Op::cos: a = std::cos(a); break;
                    case Op::tan: a = std::tan(a); break;
                    case Op::tanh: a = std::tanh(a); break;
                    case Op::abs: a = std::fabs(a); break;
                    case Op::exp: a = std::exp(std::min(a, 20.0f)); break;
                    case Op::log: a = a > 0.0f ? std::log(a) : 0.0f; break;
                    case Op::sqrt: a = a > 0.0f ? std::sqrt(a) : 0.0f; break;
                    case Op::floor: a = std::floor(a); break;
                    default: good = false; break;
                }
            }
            y = (good && sp == 1) ? stack[0] : 0.0f;
        }
        outputs[0].data[0][i] = std::isfinite(y) ? std::clamp(y, -8.0f, 8.0f) : 0.0f;
    }
    if (progSlot < kSlots) readers_[progSlot].fetch_sub(1, std::memory_order_seq_cst);
}

} // namespace abd::axmod::dsp
