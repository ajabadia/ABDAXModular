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
ABDM_WASM_EXPORT int abdm_builder_set_midi_route(std::uint32_t instanceKey,
                                                  std::uint64_t portHash,
                                                  std::uint32_t channel) noexcept;
ABDM_WASM_EXPORT int abdm_builder_set_midi_route_id(std::uint32_t instanceKey,
                                                     const char* portId,
                                                     std::uint32_t channel) noexcept;
ABDM_WASM_EXPORT int abdm_builder_set_midi_out_route(std::uint32_t instanceKey,
                                                      std::uint64_t portHash,
                                                      std::uint32_t channel) noexcept;
ABDM_WASM_EXPORT int abdm_builder_set_midi_out_route_id(std::uint32_t instanceKey,
                                                         const char* portId,
                                                         std::uint32_t channel) noexcept;
ABDM_WASM_EXPORT int abdm_builder_set_audio_bus_pair(std::uint32_t instanceKey,
                                                      std::uint32_t chL,
                                                      std::uint32_t chR) noexcept;
ABDM_WASM_EXPORT int abdm_builder_commit(std::uint32_t audioInKey, std::uint32_t audioOutKey) noexcept;

ABDM_WASM_EXPORT void abdm_note_on(int midiNote, float velocity01) noexcept;
ABDM_WASM_EXPORT void abdm_note_off(int midiNote) noexcept;
ABDM_WASM_EXPORT void abdm_all_notes_off() noexcept;
ABDM_WASM_EXPORT void abdm_note_on_routed(int midiNote,
                                           float velocity01,
                                           std::uint64_t portHash,
                                           int channel) noexcept;
ABDM_WASM_EXPORT void abdm_note_off_routed(int midiNote,
                                           std::uint64_t portHash,
                                           int channel) noexcept;
ABDM_WASM_EXPORT void abdm_pitch_bend_routed(float normalizedMinus1To1,
                                              std::uint64_t portHash,
                                              int channel) noexcept;
ABDM_WASM_EXPORT void abdm_mod_wheel_routed(float normalized0To1,
                                             std::uint64_t portHash,
                                             int channel) noexcept;
ABDM_WASM_EXPORT void abdm_midi_cc(int channel,
                                    int controller,
                                    float value01,
                                    std::uint64_t portHash) noexcept;

ABDM_WASM_EXPORT int abdm_set_param(std::uint32_t instanceKey, std::uint32_t paramIdEnum, float value) noexcept;
ABDM_WASM_EXPORT void abdm_set_transport(double bpm, int playing) noexcept;

ABDM_WASM_EXPORT void abdm_process_audio(const float* inL,
                                         const float* inR,
                                         float* outL,
                                         float* outR,
                                         int numSamples) noexcept;

ABDM_WASM_EXPORT int abdm_read_scope(float* dst, int maxSamples) noexcept;
ABDM_WASM_EXPORT float abdm_get_peak_rms() noexcept;

// Consumer thread only. Escribe registros de 32 bytes por evento:
// kind u8, channel u8, pad u16, note i32, controller i32, value f32,
// portHash u64, sourceKey u32, pad u32.
ABDM_WASM_EXPORT int abdm_drain_midi_out(std::uint8_t* dst, int maxEvents) noexcept;

} // extern "C"
