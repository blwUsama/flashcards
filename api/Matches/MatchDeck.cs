namespace Flashcards.Api.Matches;

/// <summary>
/// Deals the cards for an online match, with the same rules as the web quiz: an equal share from every
/// group (a card's main tag; round-robin, shares differ by at most one, small groups filled by the others),
/// then groups mixed so the same one doesn't come twice in a row when avoidable.
/// </summary>
public static class MatchDeck
{
    public static List<T> Deal<T, TKey>(IEnumerable<T> cards, Func<T, TKey> groupOf, int? size, Random? random = null)
    {
        var rng = random ?? Random.Shared;
        var queues = cards.GroupBy(groupOf)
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
        return Interleave(picked, groupOf, rng);
    }

    /// <summary>
    /// Spreads every group evenly: a group with n of the N cards gets n evenly spaced slots (random jitter),
    /// then same-group neighbours are separated by moving the nearest fitting card forward.
    /// </summary>
    public static List<T> Interleave<T, TKey>(List<T> cards, Func<T, TKey> groupOf, Random rng)
    {
        var same = EqualityComparer<TKey>.Default;
        var ordered = cards.GroupBy(groupOf)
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
            var before = groupOf(ordered[i - 1]);
            var current = groupOf(ordered[i]);
            if (!same.Equals(current, before)) continue;
            var j = ordered.FindIndex(i + 1, c => !same.Equals(groupOf(c), before) && !same.Equals(groupOf(c), current));
            if (j < 0) continue;
            var moved = ordered[j];
            ordered.RemoveAt(j);
            ordered.Insert(i, moved);
        }
        return ordered;
    }
}
