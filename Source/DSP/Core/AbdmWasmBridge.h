#pragma once

#include <cstdint>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define ABDM_WASM_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define ABDM_WASM_EXPORT
#endif

extern "C" {

ABDM_WASM_EXPORT void abdm_init_engine(double sampleRate) noexcept;
ABDM_WASM_EXPORT void abdm_reset_graph_builder() noexcept;
ABDM_WASM_EXPORT int abdm_builder_add_module(std::uint32_t instanceKey, std::uint32_t moduleIdEnum) noexcept;
ABDM_WASM_EXPORT int abdm_builder_add_wire(std::uint32_t fromKey,
                                          std::uint16_t fromPort,
                                          std::uint32_t toKey,
                                          std::uint16_t toPort,
                                          int normalled) noexcept;
ABDM_WASM_EXPORT int abdm_builder_commit(std::uint32_t audioInKey, std::uint32_t audioOutKey) noexcept;

ABDM_WASM_EXPORT void abdm_note_on(int midiNote, float velocity01) noexcept;
ABDM_WASM_EXPORT void abdm_note_off(int midiNote) noexcept;
ABDM_WASM_EXPORT void abdm_all_notes_off() noexcept;

ABDM_WASM_EXPORT int abdm_set_param(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept;
ABDM_WASM_EXPORT void abdm_set_transport(double bpm, int playing) noexcept;

ABDM_WASM_EXPORT void abdm_process_audio(const float* inL,
                                         const float* inR,
                                         float* outL,
                                         float* outR,
                                         int numSamples) noexcept;

ABDM_WASM_EXPORT int abdm_read_scope(float* dst, int maxSamples) noexcept;
ABDM_WASM_EXPORT float abdm_get_peak_rms() noexcept;

} // extern "C"
