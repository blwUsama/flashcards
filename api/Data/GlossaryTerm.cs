namespace Flashcards.Api.Data;

/// <summary>
/// A short definition of a term, shared by every card whose question uses it (the quiz underlines it there).
/// Opening one before answering counts as a hint.
/// </summary>
public class GlossaryTerm
{
    public int Id { get; set; }
    /// <summary>The term as it's usually written, e.g. "Host pool". Unique, ignoring case.</summary>
    public required string Term { get; set; }
    /// <summary>Other ways questions write it, e.g. "host pools", "AFD". Matched as whole words, ignoring case.</summary>
    public List<string> Aliases { get; set; } = [];
    /// <summary>One or two sentences.</summary>
    public required string Definition { get; set; }
    /// <summary>Optional "Read more" link. http(s) only.</summary>
    public string? InfoUrl { get; set; }
}
