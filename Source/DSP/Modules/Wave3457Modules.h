#pragma once

#include "Core/IModuleDsp.h"

#include <cstdint>

namespace abd::axmod::dsp {

class PassThruDspModule final : public IModuleDsp
{
public:
    explicit PassThruDspModule(spec::ModuleId moduleId) noexcept : id_(moduleId) {}
    spec::ModuleId id() const noexcept override { return id_; }
    void prepare(double, std::uint32_t) noexcept override {}
    void reset() noexcept override {}
    void setParam(spec::ParamId, float) noexcept override {}
    void process(const ProcessContext& ctx, const PortBus* inputs, PortBus* outputs) noexcept override;

private:
    spec::ModuleId id_;
};

} // namespace abd::axmod::dsp
