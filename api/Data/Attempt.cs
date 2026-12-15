namespace Flashcards.Api.Data;

public enum AttemptMode
{
    /// <summary>Scheduled review (rated, changes the card's due date).</summary>
    Study,
    /// <summary>Practice / games (unrated, schedule untouched).</summary>
    Practice,
}

/// <summary>One answer by one player to one card: the raw data behind scores and stats.</summary>
public class Attempt
{
    public int Id { get; set; }
    public int PlayerId { get; set; }
    public int CardId { get; set; }
    public bool Correct { get; set; }
    /// <summary>A definition from the glossary was opened before answering.</summary>
    public bool Hinted { get; set; }
    public AttemptMode Mode { get; set; }
    /// <summary>The game this answer was part of, if any.</summary>
    public int? GameId { get; set; }
    public DateTime AnsweredAt { get; set; } = DateTime.UtcNow;
}
