#pragma once

#include <WebView2Bridge/WebView2ResourceProvider.h>
#include <WebView2Bridge/WebView2UserDataFolder.h>

#if defined(ABDM_EMBEDDED_WEBUI) && ABDM_EMBEDDED_WEBUI
#include <AbdmWebUIAssets.h>
#include <AbdmWebUIAssetPaths.h>
#endif

#include <juce_core/juce_core.h>
#include <juce_gui_extra/juce_gui_extra.h>

#include <cstddef>
#include <cstring>
#include <optional>
#include <vector>

namespace abd::axmod::plugin::webview {

inline bool isDevServerReachable(const juce::URL& url)
{
    const auto opts = juce::URL::InputStreamOptions(juce::URL::ParameterHandling::inAddress)
                          .withHttpRequestCmd("HEAD")
                          .withConnectionTimeoutMs(150)
                          .withNumRedirectsToFollow(0);
    auto stream = url.createInputStream(opts);
    if (stream == nullptr) return false;
    if (auto* webStream = dynamic_cast<juce::WebInputStream*>(stream.get()))
    {
        return webStream->getStatusCode() == 200;
    }
    return true;
}

inline juce::String resolveInitialUrl()
{
    const auto envUrl = juce::SystemStats::getEnvironmentVariable("ABDAXMODULAR_DEV_URL", "").trim();
    if (envUrl.isNotEmpty() && envUrl != "0" && !envUrl.equalsIgnoreCase("off"))
    {
        return envUrl;
    }
#if JUCE_DEBUG
    const juce::URL viteUrl("http://localhost:5315");
    if (isDevServerReachable(viteUrl))
    {
        return "http://localhost:5315";
    }
#endif
    return {};
}

inline juce::File locateProjectRoot()
{
    const auto exeDir = juce::File::getSpecialLocation(juce::File::currentExecutableFile).getParentDirectory();
    if (exeDir.getChildFile("WebUI").getChildFile("dist").getChildFile("index.html").existsAsFile()
        || exeDir.getChildFile("WebUI").getChildFile("index.html").existsAsFile())
    {
        return exeDir;
    }

#ifdef ABDAXMODULAR_PROJECT_DIR
    const juce::File projectDir(ABDAXMODULAR_PROJECT_DIR);
    if (projectDir.getChildFile("WebUI").getChildFile("index.html").existsAsFile())
    {
        return projectDir;
    }
#endif

    const auto cwd = juce::File::getCurrentWorkingDirectory();
    if (cwd.getChildFile("WebUI").getChildFile("index.html").existsAsFile())
    {
        return cwd;
    }
    return exeDir;
}

#if defined(ABDM_EMBEDDED_WEBUI) && ABDM_EMBEDDED_WEBUI
inline const abd::webview2::BinaryAssetsCatalog& embeddedWebUiCatalog()
{
    static const abd::webview2::BinaryAssetsCatalog catalog{
        AbdmWebUIAssets::namedResourceListSize,
        AbdmWebUIAssets::namedResourceList,
        AbdmWebUIAssets::originalFilenames,
        &AbdmWebUIAssets::getNamedResource,
        AbdmWebUIAssetPaths::paths
    };
    return catalog;
}
#endif

// Paquete de modulo de usuario. `assetDir` es la carpeta del paquete o un File vacio
// cuando el .module.json va suelto en Modules/ (entonces no hay thumb ni help propios).
inline juce::var readModulePackage(const juce::File& moduleJsonFile, const juce::File& assetDir)
{
    if (!moduleJsonFile.existsAsFile()) return {};
    const auto spec = juce::JSON::parse(moduleJsonFile.loadFileAsString());
    if (!spec.isObject()) return {};

    juce::var thumb;  // void = sin miniatura (se serializa como null)
    juce::var help;
    if (assetDir.isDirectory())
    {
        for (const auto& candidate : { juce::String("thumb.webp"), juce::String("thumb.png") })
        {
            const auto file = assetDir.getChildFile(candidate);
            juce::MemoryBlock bytes;
            if (!file.existsAsFile() || !file.loadFileAsData(bytes) || bytes.getSize() == 0) continue;
            const auto mime = candidate.endsWithIgnoreCase("webp") ? "webp" : "png";
            thumb = juce::var("data:image/" + juce::String(mime) + ";base64," + juce::Base64::toBase64(bytes.getData(), bytes.getSize()));
            break;
        }
        const auto helpFile = assetDir.getChildFile("help.json");
        if (helpFile.existsAsFile()) help = juce::JSON::parse(helpFile.loadFileAsString());
    }

    juce::DynamicObject::Ptr item = new juce::DynamicObject();
    item->setProperty("spec", spec);
    item->setProperty("thumbDataUrl", thumb);
    item->setProperty("help", help);
    return juce::var(item.get());
}

// Contrato identico a /__dbg__/working-dir-modules: { ok, modules: [{ spec, thumbDataUrl, help }] }.
// Decision: se aceptan las mismas dos formas que el dev preview server, para que Standalone/VST3
// y el preview vean el mismo catalogo. Sin recursividad ni escapes en la ruta:
//   - paquete en carpeta <workingDirectory>/Modules/<nombre>/<nombre>.module.json (+ thumb y help);
//   - .module.json suelto en <workingDirectory>/Modules/ (sin miniatura ni ayuda: no tiene carpeta propia).
inline juce::var loadWorkingDirModulesPayload(const juce::String& dirArg)
{
    juce::Array<juce::var> modules;
    const auto trimmed = dirArg.trim();
    if (trimmed.isNotEmpty() && !trimmed.contains(".."))
    {
        const juce::File baseDir(trimmed);
        const juce::File modulesDir = baseDir.getChildFile("Modules");
        if (baseDir.isDirectory() && modulesDir.isDirectory())
        {
            // Paquete en carpeta: <nombre>/<nombre>.module.json (+ thumb y help).
            for (const auto& entry : juce::RangedDirectoryIterator(modulesDir, false, "*", juce::File::findDirectories))
            {
                const auto pkgDir = entry.getFile();
                if (pkgDir.isSymbolicLink() || !pkgDir.isAChildOf(modulesDir)) continue;
                const auto pkg = readModulePackage(pkgDir.getChildFile(pkgDir.getFileName() + ".module.json"), pkgDir);
                if (!pkg.isVoid()) modules.add(pkg);
            }
            // .module.json suelto en Modules/, igual que el dev preview server.
            for (const auto& entry : juce::RangedDirectoryIterator(modulesDir, false, "*.module.json", juce::File::findFiles))
            {
                const auto file = entry.getFile();
                if (file.isSymbolicLink() || !file.isAChildOf(modulesDir)) continue;
                const auto pkg = readModulePackage(file, {});
                if (!pkg.isVoid()) modules.add(pkg);
            }
        }
    }

    juce::DynamicObject::Ptr root = new juce::DynamicObject();
    root->setProperty("ok", true);
    root->setProperty("modules", modules);
    return juce::var(root.get());
}

// Contrato identico a /__dbg__/save-working-dir-file: { dir, path, content } -> { ok, file } | { ok:false, error }.
// Solo rutas relativas dentro de `dir` (sin ".." ni absolutas), como el escaneo de Modules.
inline juce::var saveWorkingDirFilePayload(const juce::String& payload)
{
    juce::DynamicObject::Ptr result = new juce::DynamicObject();
    const auto parsed = juce::JSON::parse(payload);
    auto* obj = parsed.getDynamicObject();
    const auto fail = [&result](const juce::String& error)
    {
        result->setProperty("ok", false);
        result->setProperty("error", error);
        return juce::var(result.get());
    };

    if (obj == nullptr) return fail("invalid_payload");
    const auto dir = obj->getProperty("dir").toString().trim();
    const auto relative = obj->getProperty("path").toString().trim();
    const auto content = obj->getProperty("content").toString();
    if (dir.isEmpty() || relative.isEmpty()) return fail("missing_path");
    if (relative.contains("..") || relative.startsWithChar('/') || relative.startsWithChar('\\'))
        return fail("unsafe_path");

    const juce::File baseDir(dir);
    if (!baseDir.isDirectory()) return fail("missing_dir");
    const auto target = baseDir.getChildFile(relative);
    if (!target.isAChildOf(baseDir)) return fail("unsafe_path");
    target.getParentDirectory().createDirectory();
    if (!target.replaceWithText(content)) return fail("write_failed");

    result->setProperty("ok", true);
    result->setProperty("file", target.getRelativePathFrom(baseDir));
    return juce::var(result.get());
}

// Contrato identico a /__dbg__/list-working-dir-files: { dir, suffix } -> { ok, files } | { ok:false, error }.
// Devuelve solo nombres de fichero de `dir` (no recursivo), como el escaneo de Modules/.
inline juce::var listWorkingDirFilesPayload(const juce::String& payload)
{
    juce::DynamicObject::Ptr result = new juce::DynamicObject();
    const auto fail = [&result](const juce::String& error)
    {
        result->setProperty("ok", false);
        result->setProperty("error", error);
        return juce::var(result.get());
    };

    // El var vive en una local: el puntero de getDynamicObject() no sobrevive al temporal.
    const auto parsed = juce::JSON::parse(payload);
    auto* obj = parsed.getDynamicObject();
    if (obj == nullptr) return fail("invalid_payload");
    const auto dir = obj->getProperty("dir").toString().trim();
    const auto suffix = obj->getProperty("suffix").toString().trim();
    if (dir.isEmpty() || dir.contains("..")) return fail("missing_dir");

    const juce::File baseDir(dir);
    if (!baseDir.isDirectory()) return fail("missing_dir");
    juce::Array<juce::var> files;
    const auto pattern = suffix.isEmpty() ? juce::String("*") : "*" + suffix;
    for (const auto& entry : juce::RangedDirectoryIterator(baseDir, false, pattern, juce::File::findFiles))
    {
        const auto file = entry.getFile();
        if (file.isSymbolicLink() || !file.isAChildOf(baseDir)) continue;
        files.add(file.getFileName());
    }

    result->setProperty("ok", true);
    result->setProperty("files", files);
    return juce::var(result.get());
}

// Contrato identico a /__dbg__/read-working-dir-file: { dir, path } -> { ok, file, text } | { ok:false, error }.
// Mismo criterio de ruta que la escritura: relativa, sin ".." ni absolutas.
inline juce::var readWorkingDirFilePayload(const juce::String& payload)
{
    juce::DynamicObject::Ptr result = new juce::DynamicObject();
    const auto fail = [&result](const juce::String& error)
    {
        result->setProperty("ok", false);
        result->setProperty("error", error);
        return juce::var(result.get());
    };

    // El var vive en una local: el puntero de getDynamicObject() no sobrevive al temporal.
    const auto parsed = juce::JSON::parse(payload);
    auto* obj = parsed.getDynamicObject();
    if (obj == nullptr) return fail("invalid_payload");
    const auto dir = obj->getProperty("dir").toString().trim();
    const auto relative = obj->getProperty("path").toString().trim();
    if (dir.isEmpty() || relative.isEmpty()) return fail("missing_path");
    if (relative.contains("..") || relative.startsWithChar('/') || relative.startsWithChar('\\'))
        return fail("unsafe_path");

    const juce::File baseDir(dir);
    if (!baseDir.isDirectory()) return fail("missing_dir");
    const auto target = baseDir.getChildFile(relative);
    if (!target.isAChildOf(baseDir) || !target.existsAsFile()) return fail("missing_file");

    result->setProperty("ok", true);
    result->setProperty("file", target.getRelativePathFrom(baseDir));
    result->setProperty("text", target.loadFileAsString());
    return juce::var(result.get());
}

inline std::optional<juce::WebBrowserComponent::Resource> resolveDiskResource(const juce::String& decodedPath,
                                                                            const juce::File& root)
{
    const juce::File webUiDir = root.getChildFile("WebUI");
    const juce::File distDir = webUiDir.getChildFile("dist");
    if (distDir.getChildFile("index.html").existsAsFile())
    {
        if (auto distRes = abd::webview2::resolveLocalDiskAsset(decodedPath, distDir))
        {
            if (decodedPath.endsWithIgnoreCase(".abdmod")) distRes->mimeType = "application/json";
            return distRes;
        }
    }

    if (decodedPath.startsWith("specs/"))
    {
        const juce::File target = root.getChildFile(decodedPath);
        if (target.existsAsFile() && target.isAChildOf(root))
        {
            juce::MemoryBlock mb;
            if (target.loadFileAsData(mb))
            {
                std::vector<std::byte> bytes(mb.getSize());
                if (mb.getSize() > 0) std::memcpy(bytes.data(), mb.getData(), mb.getSize());
                const juce::String mime = decodedPath.endsWithIgnoreCase(".abdmod")
                    ? juce::String("application/json")
                    : abd::webview2::getMimeTypeForFilename(decodedPath);
                return juce::WebBrowserComponent::Resource{std::move(bytes), mime};
            }
        }
        return std::nullopt;
    }

    if (auto publicRes = abd::webview2::resolveLocalDiskAsset(decodedPath, webUiDir.getChildFile("public")))
    {
        return publicRes;
    }
    if (auto webRes = abd::webview2::resolveLocalDiskAsset(decodedPath, webUiDir))
    {
        return webRes;
    }
    return std::nullopt;
}

inline std::optional<juce::WebBrowserComponent::Resource> abdmResourceProvider(const juce::String& url)
{
    const juce::String decodedPath = abd::webview2::normalizeResourcePath(url);
    if (decodedPath == "juce/juce.js" || decodedPath.endsWith("/juce.js"))
    {
        return std::nullopt;
    }
    if (decodedPath.contains(".."))
    {
        return std::nullopt;
    }

#if defined(ABDM_EMBEDDED_WEBUI) && ABDM_EMBEDDED_WEBUI
    if (auto embedded = abd::webview2::resolveEmbeddedAsset(decodedPath, embeddedWebUiCatalog()))
    {
        if (decodedPath.endsWithIgnoreCase(".abdmod"))
        {
            embedded->mimeType = "application/json";
        }
        return embedded;
    }
#endif

    if (auto diskFallback = resolveDiskResource(decodedPath, locateProjectRoot()))
    {
        return diskFallback;
    }

    return abd::webview2::resolveSharedAssetFile(decodedPath);
}

} // namespace abd::axmod::plugin::webview
