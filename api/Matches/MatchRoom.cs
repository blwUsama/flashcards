namespace Flashcards.Api.Matches;

public enum MatchStatus { Lobby, Playing, Finished }

public record MatchPlayer(int Id, string Name);

/// <summary>What every player in a room sees. Never contains an answer before it is revealed.</summary>
public record MatchState(
    string Code, MatchStatus Status, List<string> Tags, bool MatchAny, int? Size, int HostId,
    List<MatchPlayerState> Players, int Index, int Total, int? TurnPlayerId,
    PublicCard? Card, Reveal? Reveal, int? WinnerId, List<ChatMessage> Chat);

/// <summary>A chat line in a room. Id goes up by one per message in that room.</summary>
public record ChatMessage(int Id, int PlayerId, string Name, string Text, DateTime SentAt);

public record MatchPlayerState(int Id, string Name, int Score, bool Connected);

public record PublicCard(int Id, string Question, string? ImagePath, List<string> MoreImagePaths, string? ImageCredit);

public record Reveal(int PlayerId, string? Guessed, bool Correct, string Kind, string Answer, string? InfoUrl, List<string> Notes);

/// <summary>A card as the server holds it during a match (answer included — never sent before the reveal).</summary>
public record MatchCard(int Id, string Question, string Answer, string? ImagePath, List<string> MoreImagePaths,
    string? ImageCredit, string? InfoUrl, List<string> Notes);

/// <summary>One answer given in the match, for the hub to save as an attempt.</summary>
public record MatchAnswer(int PlayerId, int CardId, bool Correct);

/// <summary>Thrown for anything a player tried that the room doesn't allow; the message is shown to them.</summary>
public class MatchException(string message) : Exception(message);

/// <summary>
/// One online match: lobby (players join with the code), then play. Pure state, no I/O — the hub does the
/// database and network work. Not thread-safe on its own: callers lock the room.
/// </summary>
public class MatchRoom(string code, MatchPlayer host, int? size)
{
    public const int MaxPlayers = 2;
    /// <summary>Longest chat message, in characters.</summary>
    public const int MaxChatLength = 500;
    /// <summary>How many recent chat messages a room keeps (and sends with its state).</summary>
    public const int ChatHistory = 50;

    public string Code { get; } = code;
    public int HostId { get; } = host.Id;
    /// <summary>Only cards under these tags (each including the tags below it); empty = no tag filter.</summary>
    public List<string> Tags { get; init; } = [];
    /// <summary>True: cards need one of the tags; false: all of them.</summary>
    public bool MatchAny { get; init; }
    public int? Size { get; } = size;
    public MatchStatus Status { get; private set; } = MatchStatus.Lobby;
    public List<MatchPlayer> Players { get; } = [host];

    /// <summary>connection id → player id, for everyone currently connected.</summary>
    private readonly Dictionary<string, int> connections = new();
    private readonly Dictionary<int, int> scores = new();

    public bool IsEmpty => connections.Count == 0;

    // ---- chat: lives with the room (lobby, play and results), gone when the room closes ----
    private readonly List<ChatMessage> chat = [];
    private int nextChatId = 1;

    /// <summary>A player in the room says something. Returns the message (already added to the chat).</summary>
    public ChatMessage Say(int playerId, string? text)
    {
        var player = Players.FirstOrDefault(p => p.Id == playerId)
            ?? throw new MatchException("You're not in this match.");
        var message = (text ?? "").Trim();
        if (message.Length == 0) throw new MatchException("Type a message first.");
        if (message.Length > MaxChatLength) throw new MatchException($"Messages are at most {MaxChatLength} characters.");
        var line = new ChatMessage(nextChatId++, player.Id, player.Name, message, DateTime.UtcNow);
        chat.Add(line);
        if (chat.Count > ChatHistory) chat.RemoveRange(0, chat.Count - ChatHistory);
        return line;
    }

    // ---- play state ----
    private List<MatchCard> cards = [];
    private int index;
    private Reveal? reveal;

    /// <summary>The game row saved for this match (set by the hub when it starts).</summary>
    public int? GameId { get; set; }

    public int? TurnPlayerId => Status == MatchStatus.Playing && Players.Count == MaxPlayers ? Players[index % MaxPlayers].Id : null;

    public int? WinnerId
    {
        get
        {
            if (Status != MatchStatus.Finished || Players.Count < MaxPlayers) return null;
            int a = scores.GetValueOrDefault(Players[0].Id), b = scores.GetValueOrDefault(Players[1].Id);
            return a == b ? null : a > b ? Players[0].Id : Players[1].Id;
        }
    }

    /// <summary>Host starts with the dealt cards. Needs both players connected and an even, non-empty deck.</summary>
    public void Start(int playerId, List<MatchCard> dealt)
    {
        if (playerId != HostId) throw new MatchException("Only the host can start the match.");
        if (Status != MatchStatus.Lobby) throw new MatchException("The match has already started.");
        if (Players.Count < MaxPlayers || Players.Any(p => !connections.ContainsValue(p.Id)))
            throw new MatchException("Wait for the second player to join.");
        if (dealt.Count < 2) throw new MatchException("Not enough cards with these tags (need at least 2).");
        cards = dealt.Count % 2 == 0 ? dealt : dealt[..^1]; // same number of turns each
        index = 0;
        reveal = null;
        foreach (var p in Players) scores[p.Id] = 0;
        Status = MatchStatus.Playing;
    }

    /// <summary>The turn player answers (null guess = gives up). Returns the answer to save.</summary>
    public MatchAnswer Answer(int playerId, string? guess)
    {
        if (Status != MatchStatus.Playing) throw new MatchException("The match isn't running.");
        if (playerId != TurnPlayerId) throw new MatchException("It's not your turn.");
        if (reveal is not null) throw new MatchException("This card was already answered.");
        var card = cards[index];
        var result = string.IsNullOrWhiteSpace(guess)
            ? new Answers.MatchResult(false, Answers.MatchKind.Wrong, "")
            : Answers.AnswerMatcher.Match(guess, card.Answer);
        if (result.Correct) scores[playerId] = scores.GetValueOrDefault(playerId) + 1;
        reveal = new Reveal(playerId, string.IsNullOrWhiteSpace(guess) ? null : guess.Trim(), result.Correct,
            System.Text.Json.JsonNamingPolicy.CamelCase.ConvertName(result.Kind.ToString()), card.Answer, card.InfoUrl, card.Notes);
        return new MatchAnswer(playerId, card.Id, result.Correct);
    }

    /// <summary>Either player moves on once the card is revealed. Returns true when the match just finished.</summary>
    public bool Next(int playerId)
    {
        if (Status != MatchStatus.Playing) throw new MatchException("The match isn't running.");
        if (Players.All(p => p.Id != playerId)) throw new MatchException("You're not in this match.");
        if (reveal is null) throw new MatchException("Answer the card first.");
        index++;
        reveal = null;
        if (index < cards.Count) return false;
        Status = MatchStatus.Finished;
        return true;
    }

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
        Code, Status, Tags, MatchAny, Size, HostId,
        Players.Select(p => new MatchPlayerState(p.Id, p.Name, scores.GetValueOrDefault(p.Id), connections.ContainsValue(p.Id))).ToList(),
        Index: index, Total: cards.Count, TurnPlayerId: TurnPlayerId,
        Card: Status == MatchStatus.Playing && index < cards.Count
            ? new PublicCard(cards[index].Id, cards[index].Question, cards[index].ImagePath, cards[index].MoreImagePaths, cards[index].ImageCredit)
            : null,
        Reveal: reveal, WinnerId: WinnerId, Chat: [.. chat]);
}
