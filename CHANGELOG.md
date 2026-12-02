# Changelog

Todos los cambios notables de **`ABDAXModular`** se documentan en este fichero.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto emplea [Versionado Semántico](https://semver.org/lang/es/).

## [Unreleased]

### Added
- **Fase 0 — Cimientos documentales, auditoría y especificación de formatos (2026-12-02):**
  - Bautizo oficial del proyecto como **`ABDAXModular`** e inicialización del repositorio Git apuntando a `https://github.com/ajabadia/ABDAXModular.git` con reglas `.gitattributes` (`eol=lf`) y `.gitignore`.
  - Verificación de hardware Axoloti Core rev1.2 y toolchain Ksoloti 1.1.0 (`docs/01-hardware-y-ksoloti.md`) y formato `.axp`/`.axo` (`docs/02-formato-axoloti.md`).
  - Postmortem (`docs/03`), stack C++20 + **JUCE 9.0.3** + **`WebView2`** + `ABDShared` (`docs/07`) y auditoría cuantitativa de `ABDOmegaUnified` con rescate selectivo + Monaco oculto (`docs/08`).
  - Cierre de visión (`docs/05`), plan de Fase 1 (`docs/06`) y especificación formal de formatos (`docs/09-formatos-y-manifiestos.md`): **`.module.json`** (evolución en JSON de `omega-schema-v7`/`.acemm`, planificando que el editor genere JSON directamente en Fase 2), **`.abdmod`** (patch modular) y **`.abdmodbank`** (banco modular separado de `.abdbank`).
  - Especificación de skins por mueble/módulo, rescate skeuomórfico de `_Deprecados/ABDOmega` y estrategia de incubación/promoción hacia `UnitKit` (`UnitRackShell`) en `ABDShared` (`docs/10-skins-y-shell-skeuomorfico.md`).
  - Alineación completa con `GUIA_CREACION_SINTETIZADORES.md` y `CALIDAD_Y_ESTANDARES_VST3.md` (RCU lock-free, benchmark `0 allocs`, `DspSources.cmake`, `AutoUpdater`, 440 Hz) y política en dos capas para primitivos DSP compartidos vs. adaptadores Eurorack (`docs/11-estandares-abdshared-y-modularidad-dsp.md`).
  - Especificación interna del motor de grafo C++20 (`docs/12-motor-grafo-y-audio.md`): estándar eléctrico normalizado, sub-bloques fijos de 16 muestras (`BUFSIZE`), buses polifónicos `1..16` canales, compilación topológica con ruptura determinista de bucles de realimentación, rutas `normalled`, swap RCU por generaciones y envoltorio `ISoundEngine`.
  - Especificación del protocolo Bridge C++ ↔ `WebView2` (`docs/13-protocolo-bridge-webview2.md`): tabla de *intents* / `NativeFunction` sobre `JuceWebView2Component`, `stateSnapshot` + `paramEcho`, telemetría `ScopeTap` / `AudioThreadSnapshot` (30–60 Hz) y cajón oculto Monaco con aislamiento QWERTY vía `OverlayFocus`.
  - Mapeo 1-a-1 de módulos a cabeceras reales de `ABDShared/Code/`, inventario de módulos Fases 2–3 y arquitectura de build con **JUCE 9.0.3**, `DspSources.cmake` y `WebUI` Vite embebida (`docs/14-catalogo-modulos-y-build-juce9.md`).
