namespace Flashcards.Api.Data;

public class Card
{
    public int Id { get; set; }
    public required string Question { get; set; }
    public required string Answer { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
