using Microsoft.EntityFrameworkCore;

namespace Flashcards.Api.Data;

/// <summary>
/// Tree helpers over the adjacency list (each category knows its ParentId).
/// Works on an in-memory list: there are few categories, so loading them all is cheap and easy to test.
/// </summary>
public static class CategoryTree
{
    /// <summary>The category itself plus all categories below it (children, grandchildren, …).</summary>
    public static HashSet<int> SubtreeIds(IEnumerable<Category> all, int rootId)
    {
        var childrenOf = all.Where(c => c.ParentId != null).ToLookup(c => c.ParentId!.Value, c => c.Id);
        var result = new HashSet<int> { rootId };
        var queue = new Queue<int>([rootId]);
        while (queue.Count > 0)
        {
            foreach (var child in childrenOf[queue.Dequeue()])
            {
                if (result.Add(child)) queue.Enqueue(child); // Add() == false guards against cycles
            }
        }
        return result;
    }

    /// <summary>Loads all categories and returns the subtree of <paramref name="rootId"/>.</summary>
    public static async Task<HashSet<int>> SubtreeIdsAsync(AppDbContext db, int rootId) =>
        SubtreeIds(await db.Categories.AsNoTracking().ToListAsync(), rootId);
}
