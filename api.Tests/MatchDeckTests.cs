using Flashcards.Api.Matches;

namespace Flashcards.Api.Tests;

public class MatchDeckTests
{
    private record C(int Id, int? Cat);

    private static List<C> Deck(int cat, int count, int start) => Enumerable.Range(start, count).Select(i => new C(i, cat)).ToList();

    private static readonly List<C> FiveDecks =
        [.. Deck(1, 40, 1), .. Deck(2, 33, 100), .. Deck(3, 30, 200), .. Deck(4, 12, 300), .. Deck(5, 10, 400)];

    [Fact]
    public void Ten_cards_over_five_categories_is_two_each()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 10);
        Assert.Equal([2, 2, 2, 2, 2], Enumerable.Range(1, 5).Select(cat => dealt.Count(c => c.Cat == cat)));
    }

    [Fact]
    public void Shares_differ_by_at_most_one_and_small_categories_are_filled()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 12);
        var counts = Enumerable.Range(1, 5).Select(cat => dealt.Count(c => c.Cat == cat)).ToList();
        Assert.True(counts.Max() - counts.Min() <= 1);

        var lopsided = MatchDeck.Deal([.. Deck(1, 20, 1), .. Deck(2, 1, 100)], c => c.Cat, 6);
        Assert.Equal(6, lopsided.Count);
        Assert.Single(lopsided, c => c.Cat == 2);
    }

    [Fact]
    public void No_category_twice_in_a_row_when_avoidable()
    {
        for (var run = 0; run < 20; run++)
        {
            var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 10);
            for (var i = 1; i < dealt.Count; i++) Assert.NotEqual(dealt[i - 1].Cat, dealt[i].Cat);
        }
    }

    [Fact]
    public void No_size_deals_every_card_once()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, null);
        Assert.Equal(FiveDecks.Count, dealt.Count);
        Assert.Equal(FiveDecks.Count, dealt.Select(c => c.Id).Distinct().Count());
    }
}
