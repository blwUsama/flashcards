namespace Flashcards.Api.Scheduling;

/// <summary>How well the user remembered a card.</summary>
public enum Rating
{
    Forgot,
    Hard,
    Good,
    Easy,
}

/// <summary>A card's spaced-repetition state.</summary>
public record ReviewState(int Repetitions, int Interval, double Ease);

/// <summary>
/// The SM-2 algorithm (SuperMemo 2, the one Anki started with).
/// Pure function: no database, no clock — easy to test.
/// </summary>
public static class Sm2
{
    public const double MinEase = 1.3;

    public static ReviewState Review(ReviewState state, Rating rating)
    {
        // SM-2 grades answers 0–5; our four buttons map onto it. Below 3 counts as forgotten.
        var quality = rating switch
        {
            Rating.Forgot => 1,
            Rating.Hard => 3,
            Rating.Good => 4,
            Rating.Easy => 5,
            _ => throw new ArgumentOutOfRangeException(nameof(rating)),
        };

        int repetitions, interval;
        if (quality < 3)
        {
            // Forgotten: start over, see it again tomorrow.
            repetitions = 0;
            interval = 1;
        }
        else
        {
            interval = state.Repetitions switch
            {
                0 => 1,
                1 => 6,
                _ => (int)Math.Round(state.Interval * state.Ease, MidpointRounding.AwayFromZero),
            };
            repetitions = state.Repetitions + 1;
        }

        // Ease: Easy +0.10, Good ±0, Hard −0.14, Forgot −0.54; never below 1.3.
        var ease = state.Ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
        ease = Math.Max(MinEase, Math.Round(ease, 2, MidpointRounding.AwayFromZero));

        return new ReviewState(repetitions, interval, ease);
    }
}
