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
    Source/DSP/Modules/KsolotiModules.cpp
    Source/DSP/Modules/Wave27MutableModules.cpp
    Source/DSP/Modules/Wave28MutableModules.cpp
    Source/DSP/Modules/Wave28GridsPatterns.cpp
    Source/DSP/Modules/Wave10Modules.cpp
    Source/DSP/Modules/Wave11Modules.cpp
    Source/DSP/Modules/Wave12Modules.cpp
    Source/DSP/Modules/Wave13Modules.cpp
    Source/DSP/Modules/Wave14Modules.cpp
    Source/DSP/Modules/Wave15KsolotiModules.cpp
    Source/DSP/Modules/Wave16KsolotiModules.cpp
    Source/DSP/Modules/Wave17KsolotiModules.cpp
    Source/DSP/Modules/Wave18KsolotiModules.cpp
    Source/DSP/Modules/Wave19KsolotiModules.cpp
    Source/DSP/Modules/Wave20KsolotiModules.cpp
    Source/DSP/Modules/Wave21KsolotiModules.cpp
    Source/DSP/Modules/Wave22KsolotiModules.cpp
    Source/DSP/Modules/Wave23Modules.cpp
    Source/DSP/Modules/Wave24Modules.cpp
    Source/DSP/Modules/Wave25Modules.cpp
    Source/DSP/Modules/Wave26KsolotiModules.cpp
    Source/DSP/Modules/Wave27Modules.cpp
    Source/DSP/Modules/Wave29PolyModules.cpp
    Source/DSP/Modules/Wave30UserSamplerModule.cpp
    Source/DSP/Modules/Wave31AnalysisModules.cpp
    Source/DSP/Modules/Wave32CreativeModules.cpp
    Source/DSP/Modules/Wave33MutableModules.cpp
    Source/DSP/Modules/Wave34MutableModules.cpp
    Source/DSP/Modules/Wave35PoleZeroModules.cpp
    Source/DSP/Modules/Wave36FftModules.cpp
    Source/DSP/Modules/Wave37PdDspModules.cpp
    Source/DSP/Modules/Wave38MutableModules.cpp
    Source/DSP/Modules/BrdsPortModules.cpp
    Source/DSP/Modules/CldsModule.cpp
    Source/DSP/Modules/Wave39PortableModules.cpp
    Source/DSP/Modules/UtilityModules.cpp
    Source/DSP/Modules/Wave2Modules.cpp
    Source/DSP/Modules/Wave6Modules.cpp
    Source/DSP/Modules/Wave3457Modules.cpp
    Source/DSP/Modules/Wave3Modules.cpp
    Source/DSP/Modules/Wave5Modules.cpp
    Source/DSP/Modules/Wave7Modules.cpp
    Source/DSP/Modules/Wave8Modules.cpp
    Source/DSP/Modules/Wave9Modules.cpp
    Source/DSP/Modules/PortModules.cpp
)

set(ABDM_SHARED_DSP_SOURCES
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/ADSREnvelope.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/LFO.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/EnvelopeAnalog.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/LfoAnalog.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/OscVcoMinMg.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/OscVcoMinMgRender.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/OscVcoMinMgShaper.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/OscVcoMinMgTiming.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/VoxWaveOscillator.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/DwgsOscillator.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/MultiStageEnvelope.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/ModSequencer.cpp"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore/ControlSequencer.cpp"
)

# Plaits firmware (MIT) vendored sin cambios en Source/DSP/Vendor: motores,
# recursos y el stmlib minimo que necesitan. Se compila con avisos relajados
# porque es codigo upstream.
file(GLOB_RECURSE ABDM_VENDOR_PLAITS_SOURCES CONFIGURE_DEPENDS
    RELATIVE "${CMAKE_CURRENT_LIST_DIR}"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/Vendor/plaits/*.cc"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/Vendor/stmlib/*.cc"
)
list(APPEND ABDM_CORE_DSP_SOURCES ${ABDM_VENDOR_PLAITS_SOURCES})

set(ABDM_CORE_INCLUDE_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/Source"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP"
    "${CMAKE_CURRENT_LIST_DIR}/Source/DSP/Vendor"
)

set(ABDM_SHARED_INCLUDE_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/DspCore"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/SynthCore"
    "${CMAKE_CURRENT_LIST_DIR}/../ABDShared/Code/DspEffects"
)
