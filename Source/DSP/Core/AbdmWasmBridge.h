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
ABDM_WASM_EXPORT int abdm_builder_set_bypassed(std::uint32_t instanceKey, int bypassed) noexcept;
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
// Solo lado de control: copia el texto (UTF-8, con NUL) a un buffer fijo y, si el modulo lo usa,
// compila ahi. Nunca desde abdm_process_audio: el callback de audio no compila formulas.
ABDM_WASM_EXPORT int abdm_set_text_param(std::uint32_t instanceKey,
                                         std::uint32_t textParamIdEnum,
                                         const char* text) noexcept;
ABDM_WASM_EXPORT int abdm_set_module_sample(std::uint32_t instanceKey,
                                            const float* left,
                                            const float* right,
                                            int numFrames,
                                            double sampleRate) noexcept;
ABDM_WASM_EXPORT void abdm_set_transport(double bpm, int playing) noexcept;

ABDM_WASM_EXPORT void abdm_process_audio(const float* inL,
                                         const float* inR,
                                         float* outL,
                                         float* outR,
                                         int numSamples) noexcept;

ABDM_WASM_EXPORT int abdm_read_scope(float* dst, int maxSamples) noexcept;
ABDM_WASM_EXPORT float abdm_get_peak_rms() noexcept;
ABDM_WASM_EXPORT void abdm_set_cpu_meter_enabled(int enabled) noexcept;
ABDM_WASM_EXPORT float abdm_get_total_cpu_pct() noexcept;
ABDM_WASM_EXPORT int abdm_read_node_cpu(std::uint32_t* dstKeys, float* dstPct, int maxNodes) noexcept;
ABDM_WASM_EXPORT void abdm_set_signal_probe_target(std::uint32_t instanceKey, std::uint16_t portIndex, int input) noexcept;
ABDM_WASM_EXPORT void abdm_clear_target() noexcept;
ABDM_WASM_EXPORT int abdm_read_signal_probe(float* value, float* peak, int* activeChannels) noexcept;
ABDM_WASM_EXPORT int abdm_read_tuner(float* outFreqHz, float* outCents, int* outMidiNote) noexcept;
ABDM_WASM_EXPORT int abdm_read_cv_meter(float* outCurrentV, float* outMinV, float* outMaxV, float* outPeakToPeakV, int* outMode) noexcept;
ABDM_WASM_EXPORT int abdm_set_module_tuning(std::uint32_t instanceKey, const float* table128, int count) noexcept;
ABDM_WASM_EXPORT int abdm_read_dual_scope(float* dstA, float* dstB, int maxSamples, int* outMode, float* outGain) noexcept;
ABDM_WASM_EXPORT int abdm_read_fft_samples(float* dst, int maxSamples, float* outGain) noexcept;

// Consumer thread only. Escribe registros de 32 bytes por evento:
// kind u8, channel u8, pad u16, note i32, controller i32, value f32,
// portHash u64, sourceKey u32, pad u32.
ABDM_WASM_EXPORT int abdm_drain_midi_out(std::uint8_t* dst, int maxEvents) noexcept;

} // extern "C"
