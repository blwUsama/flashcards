namespace Flashcards.Api.Data;

/// <summary>Someone who plays quizzes (e.g. you and your co-owner). Names are unique.</summary>
public class Player
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
