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

    /// <summary>Most cards left first, never the previous card's category when another one is available.</summary>
    public static List<T> Interleave<T>(List<T> cards, Func<T, int?> categoryOf, Random rng)
    {
        var groups = cards.GroupBy(categoryOf).ToDictionary(g => g.Key ?? -1, g => new Stack<T>(g.OrderBy(_ => rng.Next())));
        var result = new List<T>(cards.Count);
        int? last = null;
        while (result.Count < cards.Count)
        {
            var candidates = groups.Where(g => g.Value.Count > 0)
                .OrderByDescending(g => g.Value.Count).ThenBy(_ => rng.Next()).ToList();
            var choice = candidates.FirstOrDefault(g => g.Key != last);
            if (choice.Value is null) choice = candidates[0];
            result.Add(choice.Value.Pop());
            last = choice.Key;
        }
        return result;
    }
}
