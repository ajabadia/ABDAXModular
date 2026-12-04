cmake_minimum_required(VERSION 3.22)
project(ABDAXModular_WASM LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

# Single-Source Anti-Drift: misma lista DspSources.cmake que MSVC nativo
include("${CMAKE_CURRENT_LIST_DIR}/../DspSources.cmake")
list(TRANSFORM ABDM_CORE_DSP_SOURCES PREPEND "../")

add_library(abdm_shared_dsp STATIC ${ABDM_SHARED_DSP_SOURCES})
target_include_directories(abdm_shared_dsp SYSTEM PUBLIC ${ABDM_SHARED_INCLUDE_DIRS})
target_compile_options(abdm_shared_dsp PRIVATE -O2 -DNDEBUG -ffp-contract=off)

add_executable(abdm_dsp ${ABDM_CORE_DSP_SOURCES})
target_include_directories(abdm_dsp PRIVATE ${ABDM_CORE_INCLUDE_DIRS})
target_include_directories(abdm_dsp SYSTEM PRIVATE ${ABDM_SHARED_INCLUDE_DIRS})
target_link_libraries(abdm_dsp PRIVATE abdm_shared_dsp)
target_compile_options(abdm_dsp PRIVATE -Wall -Wextra -Wpedantic -O2 -DNDEBUG -ffp-contract=off)
target_compile_definitions(abdm_dsp PRIVATE __EMSCRIPTEN__=1)

set_target_properties(abdm_dsp PROPERTIES
    OUTPUT_NAME "abdm_dsp"
    SUFFIX ".js"
    LINK_FLAGS "-s WASM=1 -s MALLOC=emmalloc -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=16777216 -s FILESYSTEM=0 -s EXPORTED_RUNTIME_METHODS=['ccall','cwrap','HEAPF32','HEAPU8'] -s EXPORTED_FUNCTIONS=['_abdm_init_engine','_abdm_reset_graph_builder','_abdm_builder_add_module','_abdm_builder_add_wire','_abdm_builder_set_midi_route','_abdm_builder_set_midi_route_id','_abdm_builder_set_midi_out_route','_abdm_builder_set_midi_out_route_id','_abdm_builder_set_audio_bus_pair','_abdm_builder_commit','_abdm_note_on','_abdm_note_off','_abdm_all_notes_off','_abdm_note_on_routed','_abdm_note_off_routed','_abdm_pitch_bend_routed','_abdm_mod_wheel_routed','_abdm_midi_cc','_abdm_set_param','_abdm_set_transport','_abdm_process_audio','_abdm_read_scope','_abdm_get_peak_rms','_abdm_drain_midi_out','_malloc','_free'] -O2"
)
