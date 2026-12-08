cmake_minimum_required(VERSION 3.22)

if(POLICY CMP0091)
    cmake_policy(SET CMP0091 NEW)
endif()

project(ABDAXModular VERSION 0.1.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")

include(CTest)
include("${CMAKE_CURRENT_SOURCE_DIR}/DspSources.cmake")

add_library(ABDAXModular_SharedDsp STATIC ${ABDM_SHARED_DSP_SOURCES})
target_include_directories(ABDAXModular_SharedDsp SYSTEM PUBLIC ${ABDM_SHARED_INCLUDE_DIRS})
if(MSVC)
    target_compile_options(ABDAXModular_SharedDsp PRIVATE /W3 /permissive- /Zc:__cplusplus /Zc:inline)
endif()

add_library(ABDAXModular_Core STATIC ${ABDM_CORE_DSP_SOURCES})
if(MSVC)
    set_source_files_properties(${ABDM_VENDOR_PLAITS_SOURCES} PROPERTIES COMPILE_OPTIONS "/W0")
else()
    set_source_files_properties(${ABDM_VENDOR_PLAITS_SOURCES} PROPERTIES COMPILE_OPTIONS "-w")
endif()
target_include_directories(ABDAXModular_Core PUBLIC ${ABDM_CORE_INCLUDE_DIRS})
target_include_directories(ABDAXModular_Core SYSTEM PUBLIC ${ABDM_SHARED_INCLUDE_DIRS})
target_link_libraries(ABDAXModular_Core PUBLIC ABDAXModular_SharedDsp)

if(MSVC)
    target_compile_options(ABDAXModular_Core PRIVATE /W4 /WX /permissive- /Zc:__cplusplus /Zc:inline)
else()
    target_compile_options(ABDAXModular_Core PRIVATE -Wall -Wextra -Wpedantic -Werror)
endif()

if(BUILD_TESTING)
    add_executable(ABDAXModular_Tests Tests/AbdmPhase1Tests.cpp)
    target_link_libraries(ABDAXModular_Tests PRIVATE ABDAXModular_Core)
    if(MSVC)
        target_compile_options(ABDAXModular_Tests PRIVATE /W4 /WX /permissive- /Zc:__cplusplus /Zc:inline)
    else()
        target_compile_options(ABDAXModular_Tests PRIVATE -Wall -Wextra -Wpedantic -Werror)
    endif()
    add_test(NAME ABDAXModular_Core_Tests COMMAND ABDAXModular_Tests)

    add_executable(ABDAXModular_Benchmarks Tests/AbdmBenchmarks.cpp)
    target_link_libraries(ABDAXModular_Benchmarks PRIVATE ABDAXModular_Core)
    if(MSVC)
        target_compile_options(ABDAXModular_Benchmarks PRIVATE /W4 /WX /permissive- /Zc:__cplusplus /Zc:inline)
    else()
        target_compile_options(ABDAXModular_Benchmarks PRIVATE -Wall -Wextra -Wpedantic -Werror)
    endif()
    add_test(NAME ABDAXModular_ZeroAlloc_Benchmark COMMAND ABDAXModular_Benchmarks)
endif()

option(ABDM_BUILD_PLUGIN "Build JUCE 9.0.3 VST3 & Standalone plugin targets" OFF)

if(ABDM_BUILD_PLUGIN)
    if(WIN32)
        set(JUCE_USE_WIN_WEBVIEW2 ON CACHE BOOL "Use WebView2 on Windows" FORCE)
        if(NOT DEFINED JUCE_WEBVIEW2_PACKAGE_LOCATION)
            if(DEFINED WEBVIEW2_PACKAGE_DIR AND EXISTS "${WEBVIEW2_PACKAGE_DIR}")
                set(JUCE_WEBVIEW2_PACKAGE_LOCATION "${WEBVIEW2_PACKAGE_DIR}" CACHE PATH "WebView2 package location")
            elseif(DEFINED ENV{WEBVIEW2_PACKAGE_DIR} AND EXISTS "$ENV{WEBVIEW2_PACKAGE_DIR}")
                set(JUCE_WEBVIEW2_PACKAGE_LOCATION "$ENV{WEBVIEW2_PACKAGE_DIR}" CACHE PATH "WebView2 package location")
            elseif(DEFINED ENV{JUCE_WEBVIEW2_PACKAGE_LOCATION} AND EXISTS "$ENV{JUCE_WEBVIEW2_PACKAGE_LOCATION}")
                set(JUCE_WEBVIEW2_PACKAGE_LOCATION "$ENV{JUCE_WEBVIEW2_PACKAGE_LOCATION}" CACHE PATH "WebView2 package location")
            elseif(DEFINED ENV{USERPROFILE} AND EXISTS "$ENV{USERPROFILE}/AppData/Local/PackageManagement/NuGet/Packages")
                set(JUCE_WEBVIEW2_PACKAGE_LOCATION "$ENV{USERPROFILE}/AppData/Local/PackageManagement/NuGet/Packages" CACHE PATH "WebView2 package location")
            endif()
        endif()
        add_compile_definitions(
            JUCE_USE_WIN_WEBVIEW2=1
            JUCE_USE_WIN_WEBVIEW2_WITH_STATIC_LINKING=1
        )
    endif()

    if(NOT DEFINED JUCE_PATH)
        if(DEFINED ENV{JUCE_PATH} AND EXISTS "$ENV{JUCE_PATH}/CMakeLists.txt")
            set(JUCE_PATH "$ENV{JUCE_PATH}")
        elseif(EXISTS "D:/desarrollos/juce/CMakeLists.txt")
            set(JUCE_PATH "D:/desarrollos/juce")
        elseif(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/../ABDEep/JUCE/CMakeLists.txt")
            set(JUCE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/../ABDEep/JUCE")
        elseif(EXISTS "C:/JUCE/CMakeLists.txt")
            set(JUCE_PATH "C:/JUCE")
        endif()
    endif()

    if(DEFINED JUCE_PATH AND EXISTS "${JUCE_PATH}/CMakeLists.txt")
        add_subdirectory("${JUCE_PATH}" "${CMAKE_BINARY_DIR}/juce" EXCLUDE_FROM_ALL)
    else()
        find_package(JUCE 9 CONFIG REQUIRED)
    endif()

    juce_add_plugin(ABDAXModular
        COMPANY_NAME "ABDSynths"
        PLUGIN_MANUFACTURER_CODE ABDS
        PLUGIN_CODE AXMD
        FORMATS Standalone VST3
        IS_SYNTH TRUE
        NEEDS_MIDI_INPUT TRUE
        NEEDS_MIDI_OUTPUT TRUE
        PRODUCT_NAME "ABDAXModular"
        NEEDS_WEBVIEW2 TRUE
    )

    set(ABDM_WEBVIEW2_BRIDGE_SRC "${CMAKE_CURRENT_SOURCE_DIR}/../ABDShared/Code/WebView2Bridge/WebView2ResourceProvider.cpp")

    set(ABDM_USING_DIST_WEBUI 0)
    if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/dist/index.html")
        file(GLOB_RECURSE ABDM_EMBEDDED_ASSETS CONFIGURE_DEPENDS LIST_DIRECTORIES FALSE
            "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/dist/*")
        list(FILTER ABDM_EMBEDDED_ASSETS EXCLUDE REGEX "/WebUI/dist/src/wasm/|/WebUI/dist/web-only/|/WebUI/dist/specs/schema/|monaco|codicon|\\.worker|editorWebWorkerMain")
        set(ABDM_USING_DIST_WEBUI 1)
    else()
        file(GLOB_RECURSE ABDM_WEBUI_PUBLIC_ASSETS CONFIGURE_DEPENDS LIST_DIRECTORIES FALSE
            "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/public/*")
        file(GLOB_RECURSE ABDM_WEBUI_SRC_ASSETS CONFIGURE_DEPENDS LIST_DIRECTORIES FALSE
            "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/index.html"
            "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/src/*")
        list(FILTER ABDM_WEBUI_SRC_ASSETS EXCLUDE REGEX "/WebUI/src/wasm/")
        file(GLOB ABDM_SPECS_ASSETS CONFIGURE_DEPENDS LIST_DIRECTORIES FALSE
            "${CMAKE_CURRENT_SOURCE_DIR}/specs/modules/*.module.json"
            "${CMAKE_CURRENT_SOURCE_DIR}/specs/fixtures/*.abdmod")
        set(ABDM_EMBEDDED_ASSETS
            ${ABDM_WEBUI_PUBLIC_ASSETS}
            ${ABDM_WEBUI_SRC_ASSETS}
            ${ABDM_SPECS_ASSETS}
        )
    endif()

    set(ABDM_EMBEDDED_WEBUI 0)
    list(LENGTH ABDM_EMBEDDED_ASSETS ABDM_EMBEDDED_COUNT)
    if(ABDM_EMBEDDED_COUNT GREATER 0)
        juce_add_binary_data(ABDAXModular_WebUI
            HEADER_NAME "AbdmWebUIAssets.h"
            NAMESPACE "AbdmWebUIAssets"
            SOURCES ${ABDM_EMBEDDED_ASSETS}
        )

        set(ABDM_WEBUI_PATHS_DIR "${CMAKE_CURRENT_BINARY_DIR}/abdm_webui_paths")
        file(MAKE_DIRECTORY "${ABDM_WEBUI_PATHS_DIR}")
        set(ABDM_WEBUI_PATHS_H "// Auto-generated by CMake: relative paths matching AbdmWebUIAssets.\n#pragma once\n\nnamespace AbdmWebUIAssetPaths\n{\n    inline const char* const paths[] =\n    {\n")
        file(TO_CMAKE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/dist/" ABDM_DIST_PREFIX)
        file(TO_CMAKE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/public/" ABDM_PUB_PREFIX)
        file(TO_CMAKE_PATH "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/" ABDM_WEB_PREFIX)
        foreach(ABDM_ASSET IN LISTS ABDM_EMBEDDED_ASSETS)
            file(TO_CMAKE_PATH "${ABDM_ASSET}" ABDM_ASSET_NORM)
            string(FIND "${ABDM_ASSET_NORM}" "${ABDM_DIST_PREFIX}" ABDM_IS_DIST)
            string(FIND "${ABDM_ASSET_NORM}" "${ABDM_PUB_PREFIX}" ABDM_IS_PUB)
            string(FIND "${ABDM_ASSET_NORM}" "${ABDM_WEB_PREFIX}" ABDM_IS_WEB)
            if(ABDM_IS_DIST EQUAL 0)
                file(RELATIVE_PATH ABDM_REL "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/dist" "${ABDM_ASSET}")
            elseif(ABDM_IS_PUB EQUAL 0)
                file(RELATIVE_PATH ABDM_REL "${CMAKE_CURRENT_SOURCE_DIR}/WebUI/public" "${ABDM_ASSET}")
            elseif(ABDM_IS_WEB EQUAL 0)
                file(RELATIVE_PATH ABDM_REL "${CMAKE_CURRENT_SOURCE_DIR}/WebUI" "${ABDM_ASSET}")
            else()
                file(RELATIVE_PATH ABDM_REL "${CMAKE_CURRENT_SOURCE_DIR}" "${ABDM_ASSET}")
            endif()
            file(TO_CMAKE_PATH "${ABDM_REL}" ABDM_REL)
            string(APPEND ABDM_WEBUI_PATHS_H "        \"${ABDM_REL}\",\n")
        endforeach()
        string(APPEND ABDM_WEBUI_PATHS_H "    };\n}\n")
        file(WRITE "${ABDM_WEBUI_PATHS_DIR}/AbdmWebUIAssetPaths.h" "${ABDM_WEBUI_PATHS_H}")
        target_include_directories(ABDAXModular_WebUI INTERFACE "${ABDM_WEBUI_PATHS_DIR}")
        set(ABDM_EMBEDDED_WEBUI 1)
        message(STATUS "ABDAXModular WebUI: ${ABDM_EMBEDDED_COUNT} assets embedded (dist=${ABDM_USING_DIST_WEBUI})")
    endif()

    target_sources(ABDAXModular PRIVATE
        Source/Plugin/PluginProcessor.h
        Source/Plugin/PluginProcessor.cpp
        Source/Plugin/PluginEditor.h
        Source/Plugin/PluginEditor.cpp
        Source/Plugin/AbdmWebViewHelpers.h
        "${ABDM_WEBVIEW2_BRIDGE_SRC}"
    )

    if(MSVC)
        set_source_files_properties("${ABDM_WEBVIEW2_BRIDGE_SRC}" PROPERTIES COMPILE_OPTIONS "/W3")
        target_compile_options(ABDAXModular PRIVATE /W4 /wd4100 /permissive- /Zc:__cplusplus /Zc:inline)
    else()
        target_compile_options(ABDAXModular PRIVATE -Wall -Wextra -Wpedantic)
    endif()

    target_include_directories(ABDAXModular PRIVATE
        "${CMAKE_CURRENT_SOURCE_DIR}/Source"
        "${CMAKE_CURRENT_SOURCE_DIR}/Source/DSP"
    )
    target_include_directories(ABDAXModular SYSTEM PRIVATE
        "${CMAKE_CURRENT_SOURCE_DIR}/../ABDShared/Code"
    )

    target_compile_definitions(ABDAXModular PRIVATE
        ABDAXMODULAR_PROJECT_DIR="${CMAKE_CURRENT_SOURCE_DIR}"
        ABDM_EMBEDDED_WEBUI=${ABDM_EMBEDDED_WEBUI}
        JUCE_WEB_BROWSER=1
        JUCE_USE_CURL=0
        JUCE_VST3_CAN_REPLACE_VST2=0
    )

    target_link_libraries(ABDAXModular PRIVATE
        ABDAXModular_Core
        juce::juce_audio_utils
        juce::juce_audio_processors
        juce::juce_gui_extra
    )
    if(TARGET ABDAXModular_WebUI)
        target_link_libraries(ABDAXModular PRIVATE ABDAXModular_WebUI)
    endif()
endif()
