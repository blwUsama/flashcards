using System.Collections.Concurrent;

namespace Flashcards.Api.Matches;

/// <summary>All open rooms, by code. A singleton; matches live in memory while they run.</summary>
public class MatchRooms
{
    private const string CodeLetters = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // no I or O (look like 1 and 0)
    private readonly ConcurrentDictionary<string, MatchRoom> rooms = new();

    public MatchRoom Create(MatchPlayer host, int? categoryId, int? size, List<string>? tags = null, bool matchAny = false)
    {
        while (true)
        {
            var code = new string(Enumerable.Range(0, 6).Select(_ => CodeLetters[Random.Shared.Next(CodeLetters.Length)]).ToArray());
            var room = new MatchRoom(code, host, categoryId, size) { Tags = tags ?? [], MatchAny = matchAny };
            if (rooms.TryAdd(code, room)) return room;
        }
    }

    public MatchRoom Get(string code) =>
        rooms.TryGetValue(code.Trim().ToUpperInvariant(), out var room) ? room : throw new MatchException("No match with that code.");

    public void Remove(string code) => rooms.TryRemove(code, out _);
}
