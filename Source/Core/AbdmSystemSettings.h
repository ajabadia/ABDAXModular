#pragma once

#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <sstream>
#include <string>

namespace abd::axmod::core {

struct AbdmSystemSettings
{
    std::string workingDirectory{};
    std::string locale{"es"};
    std::string colorScheme{"dark"};

    static std::string readEnvVar(const char* name)
    {
#ifdef _WIN32
        char* raw = nullptr;
        std::size_t len = 0;
        if (_dupenv_s(&raw, &len, name) == 0 && raw != nullptr)
        {
            std::string value(raw);
            std::free(raw);
            return value;
        }
        return {};
#else
        if (const char* raw = std::getenv(name); raw != nullptr && *raw != '\0')
        {
            return std::string(raw);
        }
        return {};
#endif
    }

    static std::filesystem::path defaultSettingsFilePath()
    {
#ifdef _WIN32
        if (const auto appData = readEnvVar("APPDATA"); !appData.empty())
        {
            return std::filesystem::path(appData) / "ABDSynths" / "ABDAXModular" / "settings.json";
        }
#endif
        return std::filesystem::current_path() / "abdaxmodular_settings.json";
    }

    static std::string discoverDefaultWorkingDir()
    {
#ifdef _WIN32
        if (const auto userProfile = readEnvVar("USERPROFILE"); !userProfile.empty())
        {
            const auto docsDir = std::filesystem::path(userProfile) / "Documents" / "ABDAXModular";
            std::error_code ec;
            if (std::filesystem::exists(docsDir, ec) && std::filesystem::is_directory(docsDir, ec))
            {
                return docsDir.string();
            }
        }
#endif
        const auto localDir = std::filesystem::current_path() / "ABDAXModular_Workspace";
        std::error_code ec;
        if (std::filesystem::exists(localDir, ec) && std::filesystem::is_directory(localDir, ec))
        {
            return localDir.string();
        }
        return {};
    }

    static bool ensureWorkingDirScaffold(const std::string& dirPath)
    {
        if (dirPath.empty()) return false;
        std::error_code ec;
        const std::filesystem::path root(dirPath);
        std::filesystem::create_directories(root, ec);
        if (ec) return false;
        const char* subdirs[] = {"Patches", "Banks", "Modules", "Exports", "MidiLearn"};
        for (const char* sub : subdirs)
        {
            std::filesystem::create_directories(root / sub, ec);
        }
        return true;
    }

    static std::string escapeJson(const std::string& s)
    {
        std::string out;
        out.reserve(s.size() + 8);
        for (char c : s)
        {
            if (c == '\\') out += "\\\\";
            else if (c == '"') out += "\\\"";
            else out += c;
        }
        return out;
    }

    [[nodiscard]] std::string toJson() const
    {
        std::ostringstream oss;
        oss << "{\n"
            << "  \"workingDirectory\": \"" << escapeJson(workingDirectory) << "\",\n"
            << "  \"locale\": \"" << escapeJson(locale) << "\",\n"
            << "  \"colorScheme\": \"" << escapeJson(colorScheme) << "\"\n"
            << "}\n";
        return oss.str();
    }

    bool saveToDisk() const
    {
        const auto file = defaultSettingsFilePath();
        std::error_code ec;
        std::filesystem::create_directories(file.parent_path(), ec);
        std::ofstream ofs(file, std::ios::binary | std::ios::trunc);
        if (!ofs) return false;
        ofs << toJson();
        return ofs.good();
    }

    void loadFromDisk()
    {
        const auto file = defaultSettingsFilePath();
        std::ifstream ifs(file, std::ios::binary);
        if (ifs)
        {
            std::ostringstream ss;
            ss << ifs.rdbuf();
            const std::string text = ss.str();
            auto readStr = [&](const char* key, std::string& dst) {
                const std::string needle = std::string("\"") + key + "\"";
                auto pos = text.find(needle);
                if (pos == std::string::npos) return;
                pos = text.find(':', pos + needle.size());
                if (pos == std::string::npos) return;
                const auto q1 = text.find('"', pos);
                if (q1 == std::string::npos) return;
                std::string val;
                for (std::size_t i = q1 + 1; i < text.size(); ++i)
                {
                    if (text[i] == '\\' && i + 1 < text.size()) { val += text[++i]; continue; }
                    if (text[i] == '"') break;
                    val += text[i];
                }
                dst = val;
            };
            readStr("workingDirectory", workingDirectory);
            readStr("locale", locale);
            readStr("colorScheme", colorScheme);
        }
        if (workingDirectory.empty())
        {
            workingDirectory = discoverDefaultWorkingDir();
        }
        if (locale != "es" && locale != "en") locale = "es";
        if (colorScheme != "dark" && colorScheme != "light") colorScheme = "dark";
    }
};

} // namespace abd::axmod::core
