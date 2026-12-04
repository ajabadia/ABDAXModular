#pragma once

#include <array>
#include <atomic>
#include <cstddef>
#include <cstdint>
#include <string_view>
#include <type_traits>

namespace abd::axmod::dsp {

inline constexpr std::uint32_t kMaxAudioChannels = 8;

// Hash estable de un identificador de puerto. 0 significa comodin ("*" / sin filtro).
[[nodiscard]] inline std::uint64_t hashPortId(std::string_view portId) noexcept
{
    if (portId.empty() || portId == "*") return 0;
    std::uint64_t hash = 1469598103934665603ull;
    for (const char ch : portId)
    {
        hash ^= static_cast<unsigned char>(ch);
        hash *= 1099511628211ull;
    }
    return hash;
}

struct MidiRouteSpec
{
    std::uint32_t instanceKey{0};
    std::uint64_t portHash{0}; // 0 = cualquier puerto
    std::uint16_t channel{0};  // 0 = omni, 1..16 = canal fijo
};
static_assert(std::is_trivially_copyable_v<MidiRouteSpec>, "MidiRouteSpec must be trivially copyable");

struct AudioBusPairSpec
{
    std::uint32_t instanceKey{0};
    std::uint8_t chL{0};
    std::uint8_t chR{1};
};
static_assert(std::is_trivially_copyable_v<AudioBusPairSpec>, "AudioBusPairSpec must be trivially copyable");

struct MidiEvent
{
    enum class Kind : std::uint8_t
    {
        noteOn = 1,
        noteOff = 2,
        allNotesOff = 3,
        pitchBend = 4,
        modWheel = 5,
        controlChange = 6,
    };

    Kind kind{Kind::allNotesOff};
    int note{60};
    int controller{0};
    float value{0.0f};
    std::uint64_t portHash{0};
    std::uint16_t channel{0};
    std::uint32_t sourceKey{0}; // instancia midi_out que genero el evento (telemetria)
};
static_assert(std::is_trivially_copyable_v<MidiEvent>, "MidiEvent must be trivially copyable");

// SPSC queue for MIDI produced on the audio thread and consumed by the host /
// bridge. Fixed capacity: no allocations or locks on either side.
class MidiOutQueue
{
public:
    static constexpr std::size_t kCapacity = 1024;

    bool push(const MidiEvent& event) noexcept
    {
        const std::size_t w = writeIdx_.load(std::memory_order_relaxed);
        const std::size_t r = readIdx_.load(std::memory_order_acquire);
        if ((w - r) >= kCapacity) return false;
        events_[w & kMask] = event;
        writeIdx_.store(w + 1, std::memory_order_release);
        return true;
    }

    bool pop(MidiEvent& out) noexcept
    {
        const std::size_t r = readIdx_.load(std::memory_order_relaxed);
        if (r == writeIdx_.load(std::memory_order_acquire)) return false;
        out = events_[r & kMask];
        readIdx_.store(r + 1, std::memory_order_release);
        return true;
    }

    std::size_t drain(MidiEvent* dst, std::size_t maxEvents) noexcept
    {
        if (dst == nullptr) return 0;
        std::size_t count = 0;
        while (count < maxEvents && pop(dst[count])) ++count;
        return count;
    }

    [[nodiscard]] std::size_t size() const noexcept
    {
        const std::size_t w = writeIdx_.load(std::memory_order_acquire);
        const std::size_t r = readIdx_.load(std::memory_order_acquire);
        return w - r;
    }

    // Consumer thread only.
    void clear() noexcept
    {
        readIdx_.store(writeIdx_.load(std::memory_order_acquire), std::memory_order_release);
    }

private:
    static constexpr std::size_t kMask = kCapacity - 1;
    static_assert((kCapacity & kMask) == 0, "MidiOutQueue capacity must be a power of two");

    std::array<MidiEvent, kCapacity> events_{};
    std::atomic<std::size_t> writeIdx_{0};
    std::atomic<std::size_t> readIdx_{0};
};

} // namespace abd::axmod::dsp
