namespace Flashcards.Api.Data;

/// <summary>One quiz session played by 1 or 2 players. Its attempts give the score.</summary>
public class Game
{
    public int Id { get; set; }
    public int? CategoryId { get; set; }
    /// <summary>The tag filter the game was played with (empty = all cards).</summary>
    public List<string> Tags { get; set; } = [];
    /// <summary>True when cards needed only one of the tags (match=any) instead of all of them.</summary>
    public bool MatchAny { get; set; }
    public AttemptMode Mode { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? FinishedAt { get; set; }
    public List<GamePlayer> Players { get; set; } = [];
}

/// <summary>A player in a game; Seat 0 goes first.</summary>
public class GamePlayer
{
    public int GameId { get; set; }
    public int PlayerId { get; set; }
    public int Seat { get; set; }
}
