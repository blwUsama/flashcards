namespace Flashcards.Api.Matches;

public enum MatchStatus { Lobby, Playing, Finished }

public record MatchPlayer(int Id, string Name);

/// <summary>What every player in a room sees. Never contains an answer before it is revealed.</summary>
public record MatchState(
    string Code, MatchStatus Status, int? CategoryId, int? Size, int HostId,
    List<MatchPlayerState> Players, int Index, int Total, int? TurnPlayerId,
    PublicCard? Card, Reveal? Reveal, int? WinnerId);

public record MatchPlayerState(int Id, string Name, int Score, bool Connected);

public record PublicCard(int Id, string Question, string? ImagePath, List<string> MoreImagePaths, string? ImageCredit);

public record Reveal(int PlayerId, string? Guessed, bool Correct, string Kind, string Answer, string? InfoUrl, List<string> Notes);

/// <summary>Thrown for anything a player tried that the room doesn't allow; the message is shown to them.</summary>
public class MatchException(string message) : Exception(message);

/// <summary>
/// One online match: lobby (players join with the code), then play. Pure state, no I/O — the hub does the
/// database and network work. Not thread-safe on its own: callers lock the room.
/// </summary>
public class MatchRoom(string code, MatchPlayer host, int? categoryId, int? size)
{
    public const int MaxPlayers = 2;

    public string Code { get; } = code;
    public int HostId { get; } = host.Id;
    public int? CategoryId { get; } = categoryId;
    public int? Size { get; } = size;
    public MatchStatus Status { get; private set; } = MatchStatus.Lobby;
    public List<MatchPlayer> Players { get; } = [host];

    /// <summary>connection id → player id, for everyone currently connected.</summary>
    private readonly Dictionary<string, int> connections = new();
    private readonly Dictionary<int, int> scores = new();

    public bool IsEmpty => connections.Count == 0;

    public void Connect(string connectionId, int playerId) => connections[connectionId] = playerId;

    /// <summary>Removes a connection; returns the player it belonged to.</summary>
    public int? Disconnect(string connectionId) =>
        connections.Remove(connectionId, out var playerId) ? playerId : null;

    public void Join(MatchPlayer player)
    {
        if (Players.Any(p => p.Id == player.Id)) return; // rejoining (e.g. after a refresh)
        if (Status != MatchStatus.Lobby) throw new MatchException("This match has already started.");
        if (Players.Count >= MaxPlayers) throw new MatchException("This match is full.");
        Players.Add(player);
    }

    /// <summary>A player leaves the lobby. Returns true when the room should close (the host left).</summary>
    public bool Leave(int playerId)
    {
        foreach (var c in connections.Where(c => c.Value == playerId).Select(c => c.Key).ToList()) connections.Remove(c);
        if (Status == MatchStatus.Lobby)
        {
            if (playerId == HostId) return true;
            Players.RemoveAll(p => p.Id == playerId);
        }
        return false;
    }

    public MatchState State() => new(
        Code, Status, CategoryId, Size, HostId,
        Players.Select(p => new MatchPlayerState(p.Id, p.Name, scores.GetValueOrDefault(p.Id), connections.ContainsValue(p.Id))).ToList(),
        Index: 0, Total: 0, TurnPlayerId: null, Card: null, Reveal: null, WinnerId: null);
}
