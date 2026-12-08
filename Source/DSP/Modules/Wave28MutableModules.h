#pragma once

#include "Core/IModuleDsp.h"

#if defined(_MSC_VER)
#pragma warning(push, 0)
#endif
#include "plaits/dsp/voice.h"
#include "stmlib/utils/buffer_allocator.h"
#if defined(_MSC_VER)
#pragma warning(pop)
#endif

#include <array>
#include <cstdint>

namespace abd::axmod::dsp {

// Wave 28: Mutable Instruments desktop-only ports (Plaits, Marbles, Tides,
// Warps, Ripples, Grids). JUCE-free, float-only, fixed state, no heap inside
// process(). The DSP is adapted from the MIT-licensed eurorack-master sources;
// see the copyright notice at the top of Wave28MutableModules.cpp.

// Macro oscillator: the 24 models of the Plaits 1.2 voice, taken directly from
// the firmware (vendor/plaits). Each polyphonic channel owns one plaits::Voice;
// `model` selects the engine in EngineRegistry order and `lpg_decay` drives the
// firmware LPG.
class MiPlaitsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_plaits; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

    // Limite de polifonia por instancia. 0 (o >= kVoices) deja pasar todas las
    // voces que pida la entrada; por encima del limite las voces sobran y no se
    // renderizan. Solo recorta cuantas voces suenan: cada voz que queda se
    // calcula igual, asi que la salida monofonica no cambia.
    void setPolyphonyLimit(std::uint32_t voices) noexcept
    {
        polyphonyLimit_ = (voices == 0 || voices > kVoices) ? kVoices : voices;
    }

    std::uint32_t polyphonyLimit() const noexcept { return polyphonyLimit_; }

    // Techo de polifonia por modelo, medido con `PLAITS_MODEL` en
    // AbdmBenchmarks: los motores que a 16 voces pasaban del 14 % de CPU no
    // ganan polifonia util, asi que el limite efectivo es
    // min(voices del parche, modelVoiceCeiling(model)). Cada voz se renderiza
    // igual: el techo solo cambia cuantas suenan a la vez. Los valores no viven
    // en este .cpp: se declaran en `specs/modules/mi_plaits.module.json`
    // (`polyphonyCeilings`) y llegan por `spec::kPolyphonyCeilings`. Coste
    // medido con el techo aplicado: acorde 24,3 %, cuerda 14,2 %, particulas
    // 13,3 %, modal 12,6 %, bombo 9,5 %, caja 4,5 %; el resto conserva 16 voces
    // (<= 13 %).
    static constexpr std::uint32_t modelVoiceCeiling(std::uint32_t model) noexcept
    {
        return spec::polyphonyCeiling(spec::ModuleId::mi_plaits, model, kVoices);
    }

private:
    static constexpr std::uint32_t kModels = 24;
    static constexpr std::uint32_t kVoices = 16;
    // El firmware libera el arena antes de inicializar cada motor, asi que el
    // pico por voz es el del motor mas grande (el difusor de Particle, 16 KB).
    static constexpr std::uint32_t kArenaBytes = 32u * 1024u;
    // Ring por voz: guarda las tramas ya renderizadas que aun no se han
    // consumido (hasta un bloque interno de sobra) y el paso de remuestreo.
    static constexpr std::uint32_t kRingFrames = 128;
    // Remuestreo interno -> rate del host. Por encima de 47872,34 Hz basta la
    // interpolacion lineal (sus imagenes caen por encima de 24 kHz); por debajo
    // hay que atenuar lo que quedaria sobre el Nyquist del host, asi que se usa
    // un sinc enventanado polifasico con la tabla construida en prepare().
    static constexpr int kResampleTaps = 32;
    static constexpr int kResampleHalf = kResampleTaps / 2;
    static constexpr int kResamplePhases = 256;

    struct VoiceSlot
    {
        plaits::Voice voice;
        stmlib::BufferAllocator allocator;
        float out[kRingFrames]{};
        float aux[kRingFrames]{};
        float previousGate{0.0f};
        int produced{0};
    };

    void buildResampleTable() noexcept;

    std::array<VoiceSlot, kVoices> voices_{};
    std::array<char, kVoices * kArenaBytes> arena_{};
    std::array<float, kResamplePhases * kResampleTaps> resampleTable_{};
    bool antiAlias_{false};
    double sampleRate_{48000.0};
    double sourcePosition_{0.0};
    int produced_{0};
    std::uint32_t polyphonyLimit_{kVoices};
    float model_{0.0f};
    float harmonics_{64.0f};
    float timbre_{64.0f};
    float morph_{64.0f};
    float lpgDecay_{64.0f};
};

// Musical random source: a DEJA VU register of recent draws, spread and bias
// shape the distribution, `steps` quantizes X/Y. T is a random trigger.
class MiMarblesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_marbles; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kRegisterSize = 32;

    std::array<float, kRegisterSize> reg_{};
    double phase_{0.0};
    double sampleRate_{48000.0};
    float x_{0.0f};
    float y_{0.0f};
    float rate_{64.0f};
    float dejaVu_{0.0f};
    float spread_{64.0f};
    float bias_{64.0f};
    float steps_{32.0f};
    std::uint32_t rng_{0x2545F491u};
    std::uint32_t regPos_{0};
    float prevClock_{0.0f};
    std::uint32_t tPulse_{0};
};

// Quad slope generator (Tides 2): one slope engine with four taps (unipolar,
// bipolar, inverted and phase-shifted), AD / AR / looping modes.
class MiTidesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_tides; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct VoiceState
    {
        double phase{0.0};
        float smooth{0.0f};
        float prevTrig{0.0f};
        float prevClock{0.0f};
        bool running{false};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float mode_{2.0f};
    float range_{1.0f};
    float frequency_{0.0f};
    float shape_{64.0f};
    float slope_{64.0f};
    float smoothness_{0.0f};
    float shift_{0.0f};
};

// Warps meta-modulator: five algorithms (crossfade, ring, rectify, fold, XOR)
// blended by `algorithm` plus its CV, with independent input levels.
class MiWarpsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_warps; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    double sampleRate_{48000.0};
    float algorithm_{0.0f};
    float timbre_{64.0f};
    float level1_{100.0f};
    float level2_{100.0f};
};

// Ripples: four-pole OTA ladder with drive and a two-pole tap, plus a
// band-pass built from the ladder taps.
class MiRipplesModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_ripples; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    struct VoiceState
    {
        float y1{0.0f};
        float y2{0.0f};
        float y3{0.0f};
        float y4{0.0f};
    };

    std::array<VoiceState, kMaxPolyVoices> state_{};
    double sampleRate_{48000.0};
    float cutoff_{64.0f};
    float resonance_{32.0f};
    float drive_{32.0f};
};

// Grids: three-track drum sequencer driven by this project's own 25-node
// pattern map (see Wave28GridsPatterns.h). X/Y interpolate the nodes, chaos
// sets the per-bar perturbation and the per-track densities gate each step.
class MiGridsModule final : public IModuleDsp
{
public:
    spec::ModuleId id() const noexcept override { return spec::ModuleId::mi_grids; }
    void prepare(double sampleRate, std::uint32_t maxBlock) noexcept override;
    void reset() noexcept override;
    void setParam(spec::ParamId param, float value) noexcept override;
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    static constexpr std::uint32_t kSteps = 32;
    static constexpr std::uint32_t kTracks = 3;

    std::array<std::uint32_t, kTracks> pulse_{};
    std::array<std::uint8_t, kTracks> perturb_{};
    double phase_{0.0};
    double sampleRate_{48000.0};
    float x_{64.0f};
    float y_{64.0f};
    float chaos_{0.0f};
    std::array<float, kTracks> density_{64.0f, 64.0f, 64.0f};
    std::uint32_t step_{0};
    std::uint32_t rng_{0x5EED1234u};
    float accent_{0.0f};
    float prevClock_{0.0f};
    float prevReset_{0.0f};
    bool externalClock_{false};
};

} // namespace abd::axmod::dsp
