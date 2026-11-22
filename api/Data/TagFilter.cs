using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>
/// Filtering cards by tags. Each selected tag also covers every tag below it (children, grandchildren, through any
/// parent). match=all (default): a card must be under every selected tag; match=any: under at least one.
/// </summary>
public static class TagFilter
{
    /// <summary>The selected names, cleaned, without blanks or duplicates (ignoring case).</summary>
    public static List<string> CleanNames(IEnumerable<string>? names) =>
        (names ?? []).Select(TagNames.Clean).Where(n => n.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    /// <summary>"any" → true; anything else (including missing) → all.</summary>
    public static bool IsAny(string? match) => string.Equals(match, "any", StringComparison.OrdinalIgnoreCase);

    public static async Task<IQueryable<Card>> ApplyAsync(IQueryable<Card> query, AppDbContext db, IEnumerable<string>? names, bool matchAny)
    {
        var selected = CleanNames(names);
        if (selected.Count == 0) return query;

        var byName = (await db.Tags.AsNoTracking().ToListAsync()).ToDictionary(t => t.Name, StringComparer.OrdinalIgnoreCase);
        var links = await TagGraph.LinksAsync(db);
        // An unknown tag has no cards: with "all" nothing matches, with "any" it adds nothing.
        var sets = selected
            .Select(n => byName.TryGetValue(n, out var tag) ? TagGraph.Descendants(links, tag.Id).ToList() : [])
            .ToList();

        if (matchAny)
        {
            var union = sets.SelectMany(s => s).Distinct().ToList();
            return query.Where(c => c.CardTags.Any(ct => union.Contains(ct.TagId)));
        }
        foreach (var ids in sets)
            query = query.Where(c => c.CardTags.Any(ct => ids.Contains(ct.TagId)));
        return query;
    }
}
