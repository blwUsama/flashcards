using Flashcards.Api.Matches;

namespace Flashcards.Api.Tests;

public class MatchDeckTests
{
    private record C(int Id, int? Cat);

    private static List<C> Deck(int cat, int count, int start) => Enumerable.Range(start, count).Select(i => new C(i, cat)).ToList();

    private static readonly List<C> FiveDecks =
        [.. Deck(1, 40, 1), .. Deck(2, 33, 100), .. Deck(3, 30, 200), .. Deck(4, 12, 300), .. Deck(5, 10, 400)];

    [Fact]
    public void Ten_cards_over_five_decks_is_two_each()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 10);
        Assert.Equal([2, 2, 2, 2, 2], Enumerable.Range(1, 5).Select(cat => dealt.Count(c => c.Cat == cat)));
    }

    [Fact]
    public void Shares_differ_by_at_most_one_and_small_decks_are_filled()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 12);
        var counts = Enumerable.Range(1, 5).Select(cat => dealt.Count(c => c.Cat == cat)).ToList();
        Assert.True(counts.Max() - counts.Min() <= 1);

        var lopsided = MatchDeck.Deal([.. Deck(1, 20, 1), .. Deck(2, 1, 100)], c => c.Cat, 6);
        Assert.Equal(6, lopsided.Count);
        Assert.Single(lopsided, c => c.Cat == 2);
    }

    [Fact]
    public void No_deck_twice_in_a_row_when_avoidable()
    {
        for (var run = 0; run < 20; run++)
        {
            var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, 10);
            for (var i = 1; i < dealt.Count; i++) Assert.NotEqual(dealt[i - 1].Cat, dealt[i].Cat);
        }
    }

    [Fact]
    public void No_deck_twice_in_a_row_even_at_the_end_of_the_deal()
    {
        // 6 + 5 + 4 cards used to end with two of a kind about once in 200 deals.
        List<C> cards = [.. Deck(1, 6, 1), .. Deck(2, 5, 100), .. Deck(3, 4, 200)];
        for (var run = 0; run < 2000; run++)
        {
            var dealt = MatchDeck.Deal(cards, c => c.Cat, null);
            for (var i = 1; i < dealt.Count; i++) Assert.NotEqual(dealt[i - 1].Cat, dealt[i].Cat);
        }
    }

    [Fact]
    public void A_run_that_cannot_be_avoided_stays()
    {
        var dealt = MatchDeck.Deal([.. Deck(1, 5, 1), .. Deck(2, 1, 100)], c => c.Cat, null);
        Assert.Equal(6, dealt.Count);
    }

    [Fact]
    public void No_size_deals_every_card_once()
    {
        var dealt = MatchDeck.Deal(FiveDecks, c => c.Cat, null);
        Assert.Equal(FiveDecks.Count, dealt.Count);
        Assert.Equal(FiveDecks.Count, dealt.Select(c => c.Id).Distinct().Count());
    }
}

public class MatchDeckSpreadTests
{
    private record C(int Id, int? Cat);

    [Fact]
    public void Small_decks_appear_early_not_only_at_the_end()
    {
        var cards = new List<C>();
        void Add(int cat, int count, int start) => cards.AddRange(Enumerable.Range(start, count).Select(i => new C(i, cat)));
        Add(1, 40, 1); Add(2, 33, 100); Add(3, 30, 200); Add(4, 12, 300); Add(5, 10, 400);
        var firsts = new List<int>();
        for (var run = 0; run < 200; run++)
        {
            var dealt = MatchDeck.Deal(cards, c => c.Cat, null);
            firsts.Add(dealt.FindIndex(c => c.Cat == 5));
        }
        Assert.True(firsts.Average() < 15, $"first small-deck card at {firsts.Average():F1} on average");
    }
}
