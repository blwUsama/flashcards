using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>Tag name rules, and finding (or creating) tags by name.</summary>
public static class TagNames
{
    public const int MaxLength = 60;

    /// <summary>Trimmed, with inner whitespace collapsed to single spaces. Null/blank → "".</summary>
    public static string Clean(string? name) =>
        string.Join(' ', (name ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    /// <summary>Error message for a bad name, or null when it's fine.</summary>
    public static string? Problem(string cleaned) =>
        cleaned.Length == 0 ? "Tag name is required."
        : cleaned.Length > MaxLength ? $"Tag names are at most {MaxLength} characters."
        : null;

    /// <summary>
    /// The tags with these names, in the given order without duplicates (ignoring case). Missing ones are added
    /// to the context (saved with the caller's SaveChanges) when <paramref name="create"/> is true, else skipped.
    /// </summary>
    public static async Task<List<Tag>> ResolveAsync(AppDbContext db, IEnumerable<string> names, bool create)
    {
        var all = await db.Tags.ToListAsync();
        var byName = all.ToDictionary(t => t.Name, StringComparer.OrdinalIgnoreCase);
        var result = new List<Tag>();
        foreach (var raw in names)
        {
            var name = Clean(raw);
            if (Problem(name) is not null) continue;
            if (!byName.TryGetValue(name, out var tag))
            {
                if (!create) continue;
                tag = new Tag { Name = name };
                db.Tags.Add(tag);
                byName[name] = tag;
            }
            if (!result.Contains(tag)) result.Add(tag);
        }
        return result;
    }
}
