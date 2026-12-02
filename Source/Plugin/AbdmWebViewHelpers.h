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
