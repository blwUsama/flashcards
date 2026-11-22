namespace Flashcards.Api.Matches;

/// <summary>
/// Deals the cards for an online match, with the same rules as the web quiz: an equal share from every
/// category a card sits in (round-robin, shares differ by at most one, small categories filled by the others),
/// then categories mixed so the same one doesn't come twice in a row when avoidable.
/// </summary>
public static class MatchDeck
{
    public static List<T> Deal<T>(IEnumerable<T> cards, Func<T, int?> categoryOf, int? size, Random? random = null)
    {
        var rng = random ?? Random.Shared;
        var queues = cards.GroupBy(categoryOf)
            .Select(g => g.OrderBy(_ => rng.Next()).ToList())
            .OrderBy(_ => rng.Next())
            .ToList();
        var limit = size ?? queues.Sum(q => q.Count);

        var picked = new List<T>();
        for (var round = 0; picked.Count < limit; round++)
        {
            var takers = queues.Where(q => q.Count > round).ToList();
            if (takers.Count == 0) break;
            foreach (var q in takers)
            {
                if (picked.Count == limit) break;
                picked.Add(q[round]);
            }
        }
        return Interleave(picked, categoryOf, rng);
    }

    /// <summary>
    /// Spreads every category evenly: a category with n of the N cards gets n evenly spaced slots (random jitter),
    /// then same-category neighbours are separated by moving the nearest fitting card forward.
    /// </summary>
    public static List<T> Interleave<T>(List<T> cards, Func<T, int?> categoryOf, Random rng)
    {
        var ordered = cards.GroupBy(categoryOf)
            .SelectMany(g =>
            {
                var list = g.OrderBy(_ => rng.Next()).ToList();
                return list.Select((card, i) => (card, key: (i + rng.NextDouble()) / list.Count));
            })
            .OrderBy(x => x.key)
            .Select(x => x.card)
            .ToList();

        for (var i = 1; i < ordered.Count; i++)
        {
            var before = categoryOf(ordered[i - 1]);
            if (categoryOf(ordered[i]) != before) continue;
            var current = categoryOf(ordered[i]);
            var j = ordered.FindIndex(i + 1, c => categoryOf(c) != before && categoryOf(c) != current);
            if (j < 0) continue;
            var moved = ordered[j];
            ordered.RemoveAt(j);
            ordered.Insert(i, moved);
        }
        return ordered;
    }
}
