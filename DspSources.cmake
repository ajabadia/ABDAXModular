# Shared JUCE-free C++20 DSP core & module adapter sources for ABDAXModular.
# Consumed identically by Native CMakeLists.txt, Tests, Benchmarks, and Wasm/CMakeLists.txt.

set(ABDM_CORE_DSP_SOURCES
    Source/DSP/Core/CompiledGraph.cpp
    Source/DSP/Core/GraphEngine.cpp
    Source/DSP/Core/ModularSession.cpp
    Source/DSP/Core/AbdmWasmBridge.cpp
    Source/DSP/Modules/OscFilterModules.cpp
    Source/DSP/Modules/ModEnvModules.cpp
    Source/DSP/Modules/IoUtilityModules.cpp
)

set(ABDM_SHARED_DSP_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/ADSREnvelope.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/LFO.cpp"
)

set(ABDM_CORE_INCLUDE_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/Source"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP"
)

set(ABDM_SHARED_INCLUDE_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/DspCore"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/DspEffects"
)
