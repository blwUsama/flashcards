using Flashcards.Api.Scheduling;

namespace Flashcards.Api.Tests;

public class Sm2Tests
{
    private static readonly ReviewState NewCard = new(Repetitions: 0, Interval: 0, Ease: 2.5);

    [Fact]
    public void New_card_answered_good_is_due_tomorrow()
    {
        Assert.Equal(new ReviewState(1, 1, 2.5), Sm2.Review(NewCard, Rating.Good));
    }

    [Fact]
    public void Second_good_answer_waits_six_days()
    {
        var once = Sm2.Review(NewCard, Rating.Good);
        Assert.Equal(new ReviewState(2, 6, 2.5), Sm2.Review(once, Rating.Good));
    }

    [Fact]
    public void After_that_the_interval_is_multiplied_by_ease()
    {
        var state = NewCard;
        var intervals = new List<int>();
        for (var i = 0; i < 5; i++)
        {
            state = Sm2.Review(state, Rating.Good);
            intervals.Add(state.Interval);
        }
        // 6 × 2.5 = 15, 15 × 2.5 = 37.5 → 38, 38 × 2.5 = 95
        Assert.Equal([1, 6, 15, 38, 95], intervals);
    }

    [Fact]
    public void Forgot_resets_progress_and_lowers_ease()
    {
        var learned = new ReviewState(Repetitions: 4, Interval: 38, Ease: 2.5);
        Assert.Equal(new ReviewState(0, 1, 1.96), Sm2.Review(learned, Rating.Forgot));
    }

    [Theory]
    [InlineData(Rating.Easy, 2.6)]
    [InlineData(Rating.Good, 2.5)]
    [InlineData(Rating.Hard, 2.36)]
    [InlineData(Rating.Forgot, 1.96)]
    public void Each_rating_adjusts_ease(Rating rating, double expectedEase)
    {
        Assert.Equal(expectedEase, Sm2.Review(NewCard, rating).Ease);
    }

    [Fact]
    public void Ease_never_drops_below_minimum()
    {
        var hardCard = new ReviewState(Repetitions: 0, Interval: 1, Ease: 1.4);
        Assert.Equal(Sm2.MinEase, Sm2.Review(hardCard, Rating.Forgot).Ease);
    }

    [Fact]
    public void Hard_still_counts_as_remembered()
    {
        var state = new ReviewState(Repetitions: 2, Interval: 6, Ease: 2.5);
        var next = Sm2.Review(state, Rating.Hard);
        Assert.Equal(3, next.Repetitions);
        Assert.Equal(15, next.Interval); // uses the ease from before this review
    }

    [Fact]
    public void Half_days_round_up()
    {
        // 7 × 1.5 = 10.5 → 11 (not banker's rounding to 10)
        var state = new ReviewState(Repetitions: 2, Interval: 7, Ease: 1.5);
        Assert.Equal(11, Sm2.Review(state, Rating.Good).Interval);
    }
}
