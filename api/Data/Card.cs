using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace Flashcards.Api.Data;

public class Card
{
    public int Id { get; set; }
    public required string Question { get; set; }
    public required string Answer { get; set; }
    /// <summary>Optional question image, e.g. "/api/images/abc.png". Question text may be empty when set.</summary>
    public string? ImagePath { get; set; }
    /// <summary>Extra question images after ImagePath (the quiz can switch between or cycle through them).</summary>
    public List<string> MoreImagePaths { get; set; } = [];
    /// <summary>Attribution for the image (author, license, source), required for freely licensed photos.</summary>
    public string? ImageCredit { get; set; }
    /// <summary>Optional link to learn more (shown with the answer). http(s) only.</summary>
    public string? InfoUrl { get; set; }
    /// <summary>Extra notes shown with the answer, in order. Any length (e.g. explanations, mnemonics).</summary>
    public List<string> Notes { get; set; } = [];
    /// <summary>Category the card belongs to; null = uncategorized.</summary>
    public int? CategoryId { get; set; }
    /// <summary>Tag links, in order (load with Include(c => c.CardTags).ThenInclude(t => t.Tag)).</summary>
    [JsonIgnore]
    public List<CardTag> CardTags { get; set; } = [];
    /// <summary>Tag names in order; the first is the card's main tag. Empty unless CardTags were loaded.</summary>
    [NotMapped]
    public List<string> Tags => CardTags.OrderBy(t => t.Position).Select(t => t.Tag?.Name).OfType<string>().ToList();
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>
    /// Stored (shuffled) order: a random number, so "no sort" means a mixed deck. Reassigned by POST /api/cards/reshuffle.
    /// The Id stays fixed because reviews, attempts and games refer to it.
    /// </summary>
    public int Position { get; set; } = Random.Shared.Next();

    // Spaced repetition (SM-2) state
    /// <summary>Correct answers in a row (resets to 0 when forgotten).</summary>
    public int Repetitions { get; set; }
    /// <summary>Days between the last review and the next one.</summary>
    public int Interval { get; set; }
    /// <summary>How fast the interval grows. Starts at 2.5, never below 1.3.</summary>
    public double Ease { get; set; } = 2.5;
    /// <summary>When the card should be reviewed next (UTC). New cards are due immediately.</summary>
    public DateTime DueDate { get; set; } = DateTime.UtcNow;
}
