#pragma once

#include "Core/PortBus.h"
#include "Generated/ModuleSpecs.gen.h"

#include <cstdint>

namespace abd::axmod::dsp {

class MidiOutQueue;

struct ProcessContext
{
    double sampleRate{48000.0};
    std::uint32_t numSamples{kSubBlockSize};
    double bpm{120.0};
    bool transportPlaying{false};
    MidiOutQueue* midiOut{nullptr};
};

class IModuleDsp
{
public:
    virtual ~IModuleDsp() = default;

    [[nodiscard]] virtual spec::ModuleId id() const noexcept = 0;
    virtual void prepare(double sampleRate, std::uint32_t maxBlockSize) noexcept = 0;
    virtual void reset() noexcept = 0;
    virtual void setParam(spec::ParamId param, float value) noexcept = 0;
    // Parametro de texto (p. ej. una formula). Lado de control, nunca desde process():
    // un modulo que compile texto lo hace aqui, en el setter y no en el callback de audio.
    virtual void setTextParam(spec::TextParamId param, const char* text) noexcept
    {
        (void)param;
        (void)text;
    }
    virtual void process(const ProcessContext& ctx,
                         const PortBus* inputs,
                         PortBus* outputs) noexcept = 0;
};

} // namespace abd::axmod::dsp
