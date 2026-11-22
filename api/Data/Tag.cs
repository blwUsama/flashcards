namespace Flashcards.Api.Data;

/// <summary>
/// A free-form label on cards. Names are unique, ignoring case. Tags form a graph: a tag can have several
/// broader tags (see <see cref="TagParent"/>), e.g. "Dacia" is under both "Cars" and "Made in Romania".
/// </summary>
public class Tag
{
    public int Id { get; set; }
    public required string Name { get; set; }
}

/// <summary>
/// Link from a tag to one of its broader tags: TagId is narrower than ParentId ("Dacia" → "Cars").
/// Only direct links are stored; everything above is followed when filtering (see <see cref="TagGraph"/>).
/// </summary>
public class TagParent
{
    public int TagId { get; set; }
    public int ParentId { get; set; }
}

/// <summary>A tag on a card. Position keeps the order the tags were given in; the first one is the card's main tag.</summary>
public class CardTag
{
    public int CardId { get; set; }
    public int TagId { get; set; }
    public Tag? Tag { get; set; }
    public int Position { get; set; }
}
