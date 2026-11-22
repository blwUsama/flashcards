using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>
/// Graph helpers over the direct tag links (narrower → broader). A tag can have several parents, so this is a
/// directed graph, not a tree; loops are refused when links are saved, and every walk here also guards against
/// them. Works on an in-memory list: there are few tags, so loading all links is cheap and easy to test.
/// </summary>
public static class TagGraph
{
    /// <summary>The tag itself plus every tag below it (children, grandchildren, … through any parent).</summary>
    public static HashSet<int> Descendants(IEnumerable<TagParent> links, int rootId) =>
        Walk(links.ToLookup(l => l.ParentId, l => l.TagId), rootId);

    /// <summary>The tag itself plus every tag above it (parents, grandparents, …).</summary>
    public static HashSet<int> Ancestors(IEnumerable<TagParent> links, int id) =>
        Walk(links.ToLookup(l => l.TagId, l => l.ParentId), id);

    /// <summary>True when linking <paramref name="tagId"/> under <paramref name="parentId"/> would make a loop.</summary>
    public static bool WouldCreateCycle(IEnumerable<TagParent> links, int tagId, int parentId) =>
        Descendants(links, tagId).Contains(parentId);

    /// <summary>
    /// For each selected tag, the set of tags that count as it (itself and everything below).
    /// A card matches a set when one of its own tags is in it.
    /// </summary>
    public static List<HashSet<int>> ExpandSelection(IEnumerable<TagParent> links, IEnumerable<int> selected)
    {
        var list = links.ToList();
        return selected.Distinct().Select(id => Descendants(list, id)).ToList();
    }

    /// <summary>
    /// Whether a card with these tags passes the filter: under every selected tag (all) or under at least one (any).
    /// No selection lets every card through.
    /// </summary>
    public static bool Matches(IEnumerable<int> cardTagIds, List<HashSet<int>> expanded, bool matchAny)
    {
        if (expanded.Count == 0) return true;
        var own = cardTagIds.ToList();
        return matchAny
            ? expanded.Any(set => own.Any(set.Contains))
            : expanded.All(set => own.Any(set.Contains));
    }

    public static async Task<List<TagParent>> LinksAsync(AppDbContext db) =>
        await db.TagParents.AsNoTracking().ToListAsync();

    private static HashSet<int> Walk(ILookup<int, int> next, int start)
    {
        var result = new HashSet<int> { start };
        var queue = new Queue<int>([start]);
        while (queue.Count > 0)
        {
            foreach (var id in next[queue.Dequeue()])
            {
                if (result.Add(id)) queue.Enqueue(id); // Add() == false guards against loops in bad data
            }
        }
        return result;
    }
}
