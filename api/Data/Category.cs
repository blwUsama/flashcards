namespace Flashcards.Api.Data;

/// <summary>
/// A group of cards. Categories form a tree (adjacency list): each one points to its parent,
/// top-level categories have ParentId = null. Nesting is not used yet (see ROADMAP Phase 6).
/// </summary>
public class Category
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public int? ParentId { get; set; }
    public Category? Parent { get; set; }
}
